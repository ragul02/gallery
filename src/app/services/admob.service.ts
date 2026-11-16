import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  NativeAdFeed,
  NativeAdPluginEvents,
  NativeAdTemplate
} from '@capacitor-community/admob';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AdmobService {
  private initialization?: Promise<boolean>;
  private activeBannerId?: string;
  private activeBannerLoaded = false;
  privacyOptionsRequired = false;
  get nativeAdsConfigured(): boolean {
    return Capacitor.getPlatform() === 'android' &&
      (environment.admob.isTesting || !!environment.admob.nativeAdUnitId);
  }
  get bannerAdsConfigured(): boolean {
    return Capacitor.getPlatform() === 'android' &&
      (environment.admob.isTesting || environment.admob.bannerAdUnitIds.length > 0);
  }

  async showViewerBanner(
    mediaType: 'image' | 'video',
    onLoaded: () => void,
    onFailure: () => void
  ): Promise<import('@capacitor/core').PluginListenerHandle[]> {
    if (!this.bannerAdsConfigured || !(await this.initialize())) return [];
    const adId = environment.admob.isTesting
      ? 'ca-app-pub-3940256099942544/9214589741'
      : environment.admob.bannerAdUnitIds[mediaType === 'video' ? 1 : 0] || environment.admob.bannerAdUnitIds[0];
    if (!adId) return [];

    const loadedListener = await AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
      this.activeBannerLoaded = true;
      onLoaded();
    });
    const failedListener = await AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => {
      this.activeBannerId = undefined;
      this.activeBannerLoaded = false;
      onFailure();
    });

    try {
      if (this.activeBannerId === adId) {
        await AdMob.resumeBanner();
        if (this.activeBannerLoaded) onLoaded();
      } else {
        if (this.activeBannerId) await AdMob.removeBanner();
        this.activeBannerId = adId;
        this.activeBannerLoaded = false;
        await AdMob.showBanner({ adId, adSize: BannerAdSize.BANNER, position: BannerAdPosition.BOTTOM_CENTER });
      }
      return [loadedListener, failedListener];
    } catch (error) {
      this.activeBannerId = undefined;
      this.activeBannerLoaded = false;
      await loadedListener.remove();
      await failedListener.remove();
      onFailure();
      console.warn('AdMob banner unavailable:', error);
      return [];
    }
  }

  async hideViewerBanner(): Promise<void> {
    if (this.activeBannerId) await AdMob.hideBanner().catch(() => undefined);
  }

  async resumeViewerBanner(): Promise<void> {
    if (this.activeBannerId) await AdMob.resumeBanner().catch(() => undefined);
  }

  async removeViewerBanner(): Promise<void> {
    if (!this.activeBannerId) return;
    await AdMob.removeBanner().catch(() => undefined);
    this.activeBannerId = undefined;
    this.activeBannerLoaded = false;
  }

  async showPrivacyOptions(): Promise<void> {
    if (Capacitor.getPlatform() !== 'android') return;
    try { await AdMob.showPrivacyOptionsForm(); }
    catch (error) { console.warn('AdMob privacy options unavailable:', error); }
  }

  async initialize(): Promise<boolean> {
    if (Capacitor.getPlatform() !== 'android') return false;
    if (!this.initialization) this.initialization = this.initializeSdk();
    return this.initialization;
  }

  async createFeed(feedId: string): Promise<NativeAdFeed | undefined> {
    if (!this.nativeAdsConfigured) return undefined;
    if (!(await this.initialize())) return undefined;
    if (!environment.admob.isTesting && !environment.admob.nativeAdUnitId) return undefined;

    try {
      return await NativeAdFeed.create({
        feedId,
        template: NativeAdTemplate.Small,
        isTesting: environment.admob.isTesting,
        adId: environment.admob.nativeAdUnitId || undefined,
        androidScrollSnapshot: true,
        style: {
          backgroundColor: '#ffffff',
          cornerRadius: 12,
          headlineColor: '#202124',
          bodyColor: '#686b73',
          callToActionBackgroundColor: '#5b5bd6',
          callToActionTextColor: '#ffffff'
        }
      });
    } catch (error) {
      console.warn('AdMob feed unavailable:', error);
      return undefined;
    }
  }

  addFeedFailureListener(feed: NativeAdFeed, onFailure: (slotKey: string) => void) {
    return feed.addListener(NativeAdPluginEvents.FailedToLoad, event => onFailure(event.slotKey));
  }

  private async initializeSdk(): Promise<boolean> {
    try {
      const consent = await AdMob.requestConsentInfo();
      const resolvedConsent = consent.isConsentFormAvailable && consent.status === AdmobConsentStatus.REQUIRED
        ? await AdMob.showConsentForm()
        : consent;
      this.privacyOptionsRequired = String(resolvedConsent.privacyOptionsRequirementStatus) === 'REQUIRED';
      if (!resolvedConsent.canRequestAds) return false;
      await AdMob.initialize();
      return true;
    } catch (error) {
      console.warn('AdMob initialization unavailable:', error);
      return false;
    }
  }
}

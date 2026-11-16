export const environment = {
  production: false,
  admob: {
    isTesting: true,
    // Native feed placements require native-format AdMob units in production.
    nativeAdUnitId: '',
    bannerAdUnitIds: [] as string[]
  }
};

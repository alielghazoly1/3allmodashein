/**
 * The device as the browser itself describes it — phone model, Android version, exact browser version —
 * through navigator.userAgentData (Chrome, Samsung Internet, Edge…). Since 2023 Chrome on Android no longer writes
 * the model in its user-agent ("Android 10; K"), so this is the only place it is still found.
 * Safari and Firefox don't offer it → {} ("nothing more to tell": the server reads the user-agent alone).
 * Read once per page.
 */
let reading;

export function deviceHints() {
  reading ??= (async () => {
    const data = typeof navigator === 'undefined' ? undefined : navigator.userAgentData;
    if (!data?.getHighEntropyValues) return {};
    try {
      const { mobile, platform, platformVersion, model, fullVersionList } = await data.getHighEntropyValues([
        'model',
        'platformVersion',
        'fullVersionList',
      ]);
      return { mobile, platform, platformVersion, model, fullVersionList: fullVersionList?.slice(0, 8) };
    } catch {
      return { mobile: data.mobile, platform: data.platform };
    }
  })();
  return reading;
}

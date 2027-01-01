import 'dart:async';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:material_ui/material_ui.dart';

import '../data/app.dart';
import '../data/models.dart';
import 'sign_in.dart';
import 'theme.dart';

/// Ads come from AdMob, which also asks Meta, Unity, AppLovin and InMobi once those are turned on in AdMob's mediation.
/// They stay out of the way: one at the end of a page, one after a saved bill at most once a day, none while someone
/// is shopping. A family on the "plus" plan gets none.
class AdPlan {
  const AdPlan(this._remote);

  final Json _remote;

  /// Google's own test units, which always answer and never pay.
  static const _testBanner = 'ca-app-pub-3940256099942544/9214589741';
  static const _testInterstitial = 'ca-app-pub-3940256099942544/1033173712';

  String _unit(String name, String test) => switch (_remote[name]) { final String id when id.isNotEmpty => id, _ => test };
  String get banner => _unit('banner', _testBanner);
  String get interstitial => _unit('interstitial', _testInterstitial);
  Duration get interstitialGap => Duration(hours: (_remote['interstitial_hours'] as num? ?? 24).toInt());
}

/// Null when there are no ads: a paid plan, ads turned off on the server, or no consent.
final adsProvider = FutureProvider<AdPlan?>((ref) async {
  if (!Platform.isAndroid) return null;
  final plan = ref.watch(appProvider.select((app) => app.family?.plan ?? 'free'));
  final remote = ((await ref.watch(remoteProvider.future))['ads'] as Map?)?.cast<String, Object?>() ?? const {};
  if (plan != 'free' || remote['enabled'] != true) return null;
  if (!await _mayAsk()) return null;
  await MobileAds.instance.initialize();
  return AdPlan(remote);
});

/// In Europe and some other places people decide first. Google's form knows where that is.
Future<bool> _mayAsk() async {
  final asked = Completer<void>();
  void done([Object? _]) => asked.isCompleted ? null : asked.complete();
  ConsentInformation.instance.requestConsentInfoUpdate(
    ConsentRequestParameters(),
    () => ConsentForm.loadAndShowConsentFormIfRequired(done),
    done,
  );
  await asked.future.timeout(const Duration(minutes: 3), onTimeout: () {});
  return ConsentInformation.instance.canRequestAds();
}

/// Whether people here may change their mind about ads, which Google's form must then offer at any time.
final adChoicesProvider = FutureProvider<bool>((ref) async =>
    await ref.watch(adsProvider.future) != null &&
    await ConsentInformation.instance.getPrivacyOptionsRequirementStatus() == PrivacyOptionsRequirementStatus.required);

void showAdChoices() => ConsentForm.showPrivacyOptionsForm((_) {});

/// One quiet ad at the end of a page. It takes no room until there is an ad.
class AdSlot extends ConsumerStatefulWidget {
  const AdSlot({super.key});

  @override
  ConsumerState<AdSlot> createState() => _AdSlotState();
}

class _AdSlotState extends ConsumerState<AdSlot> {
  BannerAd? _ad;
  double _height = 0;
  bool _asked = false;

  @override
  void dispose() {
    unawaited(_ad?.dispose());
    super.dispose();
  }

  void _load(AdPlan plan, int width) {
    _asked = true;
    final ad = BannerAd(
      adUnitId: plan.banner,
      size: AdSize.getInlineAdaptiveBannerAdSize(width, 130),
      request: const AdRequest(),
      listener: BannerAdListener(
        onAdLoaded: (loaded) async {
          final size = await (loaded as BannerAd).getPlatformAdSize();
          if (!mounted || size == null) return unawaited(loaded.dispose());
          setState(() {
            _ad = loaded;
            _height = size.height.toDouble();
          });
        },
        onAdFailedToLoad: (failed, _) => unawaited(failed.dispose()),
      ),
    );
    unawaited(ad.load());
  }

  @override
  Widget build(BuildContext context) {
    final plan = ref.watch(adsProvider).value;
    if (plan == null) return const SizedBox.shrink();
    return LayoutBuilder(builder: (context, room) {
      if (!_asked) _load(plan, room.maxWidth.floor());
      final ad = _ad;
      if (ad == null) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(top: 26),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(18),
          child: Container(height: _height, color: context.c.surface, alignment: Alignment.center, child: AdWidget(ad: ad)),
        ),
      );
    });
  }
}

/// The one ad that fills the screen. It waits until a bill is saved, and comes at most once a day.
class BillAd {
  BillAd(this._ref);

  final Ref _ref;
  InterstitialAd? _ready;

  bool _isDue(AdPlan plan) {
    final last = _ref.read(storeProvider).values['ad'] as int? ?? 0;
    return now().millisecondsSinceEpoch - last >= plan.interstitialGap.inMilliseconds;
  }

  /// Fetched while the bill is being checked, so that nobody waits for it.
  Future<void> prepare() async {
    final plan = await _ref.read(adsProvider.future).catchError((Object _) => null);
    if (plan == null || _ready != null || !_isDue(plan)) return;
    await InterstitialAd.load(
      adUnitId: plan.interstitial,
      request: const AdRequest(),
      adLoadCallback: InterstitialAdLoadCallback(onAdLoaded: (ad) => _ready = ad, onAdFailedToLoad: (_) {}),
    );
  }

  Future<void> show() async {
    final ad = _ready;
    _ready = null;
    if (ad == null) return;
    ad.fullScreenContentCallback = FullScreenContentCallback(
      onAdDismissedFullScreenContent: (ad) => unawaited(ad.dispose()),
      onAdFailedToShowFullScreenContent: (ad, _) => unawaited(ad.dispose()),
    );
    _ref.read(storeProvider).save({'ad': now().millisecondsSinceEpoch});
    await ad.show();
  }
}

final billAdProvider = Provider<BillAd>(BillAd.new);

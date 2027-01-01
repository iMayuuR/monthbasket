import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import 'ads.dart';
import 'drawings.dart';
import 'parts.dart';
import 'sign_in.dart';
import 'theme.dart';
import 'widgets.dart';

/// Where to get the newest version, when this is not it. The server knows the newest one's number.
final newVersionProvider = FutureProvider<Uri?>((ref) async {
  final news = ((await ref.watch(remoteProvider.future))['app'] as Map?)?.cast<String, Object?>() ?? const {};
  final address = Uri.tryParse('${news['download_url'] ?? ''}');
  if (address == null || !address.isScheme('https')) return null;
  final here = int.tryParse((await PackageInfo.fromPlatform()).buildNumber) ?? 0;
  final newest = [news['latest_build'], news['min_build']].whereType<num>().fold<num>(0, (a, b) => a > b ? a : b);
  return here > 0 && newest > here ? address : null;
});

/// The bottom of the settings: which app and version this is, privacy and licences.
class About extends ConsumerWidget {
  const About({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s) = (context.c, context.s);
    Widget link(String text, VoidCallback onTap) => Press(
          onTap: onTap,
          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14), child: Text(text, style: Type.label.copyWith(color: c.muted))),
        );
    return Padding(
      padding: const EdgeInsets.only(top: 26),
      child: Column(
        children: [
          const Logo(size: 46),
          const SizedBox(height: 10),
          Text('MonthBasket', style: Type.name),
          FutureBuilder(
            future: PackageInfo.fromPlatform(),
            builder: (context, info) => Text(info.hasData ? s.version(info.data!.version) : '', style: Type.small.copyWith(color: c.muted)),
          ),
          Wrap(
            alignment: WrapAlignment.center,
            children: [
              link(s.privacy, () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const PrivacyPage()))),
              if (ref.watch(adChoicesProvider).value ?? false) link(s.adChoices, showAdChoices),
              link(s.licences, () => showLicensePage(context: context, applicationName: 'MonthBasket')),
            ],
          ),
        ],
      ),
    );
  }
}

/// What the app keeps and who sees it. The same words are on the website, in app/privacy.
const privacyWords = [
  (
    'What we keep',
    'The name and picture you choose, your family\'s name, and what your family writes in the app: lists, prices, budgets and bills. '
        'If you sign in with an email address or Google, we keep that address so that you can come back. We do not ask for your phone number or contacts.',
  ),
  (
    'Who sees it',
    'Only the people in your family. They join with your family\'s code, so give it only to people you trust. The head of the family can remove people and make a new code at any time.',
  ),
  (
    'Photos, lists and your voice',
    'A photo of a bill or list, or a request such as "pav bhaji for 10 people", goes through our server to the AI service your family\'s key belongs to, '
        'such as Google Gemini, and is read there. We do not keep the photo. Speech is turned into text by your phone\'s own speech service.',
  ),
  (
    'Your keys',
    'An AI or price key is kept encrypted on our server and is used only for your family. Nobody can read it back in the app.',
  ),
  (
    'Prices in your area',
    'To show what things cost near you, we work out the middle price from bills in the same postal code. It is shown only when at least three families have bought the item, and never says who they are.',
  ),
  (
    'Ads',
    'The free app shows ads from Google AdMob and its partners. They may use your phone\'s advertising ID and a rough location taken from your internet address. '
        'Where the law asks for it, you are asked first. Your lists, prices and bills are never given to them.',
  ),
  (
    'Leaving',
    'Delete your account on the Family page and your name and sign-in are gone at once. Your family keeps its lists. When the last person leaves, the family and everything in it is deleted too.',
  ),
];

class PrivacyPage extends StatelessWidget {
  const PrivacyPage({super.key});

  @override
  Widget build(BuildContext context) => SubPage(
        title: context.s.privacy,
        children: [
          for (final (title, text) in privacyWords)
            Directionality(
              textDirection: TextDirection.ltr,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 22),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Type.heading),
                    const SizedBox(height: 6),
                    Text(text, style: Type.body.copyWith(color: context.c.muted, height: 1.5)),
                  ],
                ),
              ),
            ),
        ],
      );
}

/// The letters and most pictures come from others, who ask to be named.
void addLicences() => LicenseRegistry.addLicense(() async* {
      for (final (name, file) in const [('Anek (letters)', 'anek'), ('Fluent Emoji (pictures)', 'fluent-emoji')]) {
        yield LicenseEntryWithLineBreaks([name], await rootBundle.loadString('assets/licences/$file.txt', cache: false));
      }
    });

/// Opens the page with the newest version.
Future<void> getNewVersion(Uri address) => launchUrl(address, mode: LaunchMode.externalApplication);

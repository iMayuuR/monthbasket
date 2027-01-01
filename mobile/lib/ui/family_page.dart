import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show NumberFormat;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../core/estimates.dart';
import '../data/app.dart';
import '../data/models.dart';
import '../l10n/languages.dart';
import 'drawings.dart';
import 'home.dart';
import 'item_sheet.dart';
import 'keys_sheet.dart';
import 'language_sheet.dart';
import 'parts.dart';
import 'prefs.dart';
import 'share_list.dart';
import 'sign_in.dart';
import 'theme.dart';
import 'update_prices.dart';
import 'welcome.dart';
import 'widgets.dart';
import 'words.dart';

/// Stores that the price service knows, with the name it knows them by.
const stores = {
  'JioMart': 'JioMart', 'DMart': 'DMart', 'BigBasket': 'BigBasket', 'BlinkIt': 'Blinkit', 'Zepto': 'Zepto', 'Swiggy': 'Instamart', //
  'Minutes': 'Flipkart Minutes', 'Amazon': 'Amazon', 'StarQuik': 'Star', 'Spencers': "Spencer's", 'NaturesBasket': "Nature's Basket", //
  'Ratnadeep': 'Ratnadeep', 'Namdharis': "Namdhari's", 'Vishal': 'Vishal Mega Mart', 'Spar': 'SPAR',
};

/// Runs something that needs the server, and says so when it fails.
Future<bool> attempt(BuildContext context, Future<void> Function() work) async {
  final (messenger, w) = (context, context.w);
  try {
    await work();
    return true;
  } on AppError catch (error) {
    if (messenger.mounted) toast(messenger, w.error(error));
    return false;
  }
}

/// The people, what they share, and the settings of this phone.
class FamilyPage extends ConsumerWidget {
  const FamilyPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = context.s;
    final app = ref.watch(appProvider);
    final family = app.family;
    return MainPage(title: s.tabFamily, slivers: [
      if (family == null)
        SliverToBoxAdapter(child: _Alone())
      else ...[
        SliverToBoxAdapter(child: _Invite(family)),
        SliverToBoxAdapter(child: SectionTitle(family.name.isEmpty ? s.members : family.name, trailing: app.isOwner ? _EditName(family) : null)),
        SliverToBoxAdapter(child: _Members(app)),
      ],
      SliverToBoxAdapter(child: SectionTitle(s.prices)),
      SliverToBoxAdapter(child: family == null ? RowGroup([_currencyRow(context, app)]) : _PricesPanel(family)),
      if (family != null) ...[
        SliverToBoxAdapter(child: SectionTitle(s.aiKey)),
        SliverToBoxAdapter(child: _AiPanel(app)),
      ],
      SliverToBoxAdapter(child: SectionTitle(s.settings)),
      const SliverToBoxAdapter(child: _Settings()),
      if (family != null) ...[
        SliverToBoxAdapter(child: SectionTitle(s.account)),
        const SliverToBoxAdapter(child: _Account()),
      ],
      const SliverToBoxAdapter(child: _About()),
    ]);
  }
}

/// Using the app without a family, until there is one.
class _Alone extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final s = context.s;
    void open(Widget page) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));
    return Panel(
      radius: 28,
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [for (final (i, face) in const [2, 0, 1, 5].indexed) Transform.translate(offset: Offset(-8.0 * i + 12, 0), child: Face(face, size: 58, ring: context.c.surface))],
          ),
          const SizedBox(height: 18),
          Text(s.welcomeText, textAlign: TextAlign.center, style: Type.heading),
          const SizedBox(height: 18),
          BigButton(s.startFamily, icon: LucideIcons.house, onTap: () => open(const EnterPage(join: false))),
          const SizedBox(height: 10),
          BigButton(s.haveCode, tone: Tone.soft, icon: LucideIcons.ticket, onTap: () => open(const EnterPage(join: true))),
        ],
      ),
    );
  }
}

/// The code, big enough to read out, and a picture of it to scan.
class _Invite extends StatelessWidget {
  const _Invite(this.family);

  final Family family;

  @override
  Widget build(BuildContext context) {
    final (c, s) = (context.c, context.s);
    final code = family.code;
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(color: c.accent, borderRadius: BorderRadius.circular(28)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(s.invite, style: Type.heading.copyWith(color: c.accentInk)),
                    const SizedBox(height: 12),
                    Text(s.familyCode, style: Type.small.copyWith(color: c.accentInk.withValues(alpha: 0.8))),
                    Press(
                      label: '${s.familyCode}: ${code.split('').join(' ')}. ${s.copy}',
                      onTap: () {
                        Clipboard.setData(ClipboardData(text: code));
                        HapticFeedback.lightImpact();
                        toast(context, s.copied);
                      },
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Flexible(child: FittedBox(fit: BoxFit.scaleDown, child: Text(code, textDirection: TextDirection.ltr, style: Type.title.copyWith(letterSpacing: 2.5, color: c.accentInk)))),
                          const SizedBox(width: 9),
                          Icon(LucideIcons.copy, size: 18, color: c.accentInk),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 14),
              Press(
                label: s.scanToJoin,
                onTap: () => _bigCode(context),
                child: _Qr(code, size: 92),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Press(
            onTap: () => shareInvite(context, code, inviteLink(code)),
            child: Container(
              constraints: const BoxConstraints(minHeight: 52),
              alignment: Alignment.center,
              decoration: BoxDecoration(color: c.accentInk.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(18)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(LucideIcons.share2, size: 19, color: c.accentInk),
                  const SizedBox(width: 10),
                  Flexible(child: Text(s.share, style: Type.name.copyWith(color: c.accentInk))),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _bigCode(BuildContext context) => showSheet<void>(
        context,
        builder: (context) => Column(
          children: [
            SheetTitle(context.s.scanToJoin),
            _Qr(family.code, size: 260),
            const SizedBox(height: 18),
            Text(family.code, style: Type.display.copyWith(letterSpacing: 5)),
          ],
        ),
      );
}

class _Qr extends StatelessWidget {
  const _Qr(this.code, {required this.size});

  final String code;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        padding: EdgeInsets.all(size * 0.07),
        decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(size * 0.16)),
        child: QrImageView(
          data: inviteLink(code),
          padding: EdgeInsets.zero,
          eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Color(0xFF1C1712)),
          dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.circle, color: Color(0xFF1C1712)),
        ),
      );
}

class _EditName extends ConsumerWidget {
  const _EditName(this.family);

  final Family family;

  @override
  Widget build(BuildContext context, WidgetRef ref) => RoundButton(
        LucideIcons.pencil,
        label: context.s.familyName,
        size: 38,
        onTap: () async {
          final name = await askText(context, title: context.s.familyName, label: context.s.familyName, text: family.name, most: 40);
          if (name == null || name.isEmpty || !context.mounted) return;
          await attempt(context, () => ref.read(appProvider.notifier).editFamily({'name': name}));
        },
      );
}

class _Members extends ConsumerWidget {
  const _Members(this.app);

  final AppState app;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s) = (context.c, context.s);
    return RowGroup([
      for (final member in app.members)
        RowButton(
          icon: LucideIcons.user,
          leading: Face(member.avatar, size: 46, ring: member.owner ? c.accent : null),
          title: member.id == app.me ? '${member.name} (${s.you})' : member.name,
          text: app.shopping.contains(member.id) ? s.isShopping(member.name) : (member.owner ? s.head : null),
          trailing: app.shopping.contains(member.id) ? LiveDot(color: c.accent) : null,
          onTap: member.id == app.me
              ? () => editMe(context, ref, member)
              : app.isOwner
                  ? () => _manage(context, ref, member)
                  : null,
        ),
    ]);
  }

  Future<void> _manage(BuildContext context, WidgetRef ref, Member member) async {
    final s = context.s;
    final choice = await showSheet<String>(
      context,
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(member.name),
          RowGroup([
            RowButton(icon: LucideIcons.crown, title: s.makeHead, onTap: () => Navigator.pop(context, 'head')),
            RowButton(icon: LucideIcons.userMinus, title: s.removePerson, danger: true, onTap: () => Navigator.pop(context, 'remove')),
          ]),
        ],
      ),
    );
    if (choice == null || !context.mounted) return;
    final sure = await confirm(context, title: choice == 'head' ? '${s.makeHead}: ${member.name}?' : '${s.removePerson}: ${member.name}?', action: choice == 'head' ? s.makeHead : s.remove);
    if (!sure || !context.mounted) return;
    final notifier = ref.read(appProvider.notifier);
    await attempt(context, () => choice == 'head' ? notifier.handOver(member) : notifier.removeMember(member));
  }
}

/// A person's own name and picture.
Future<void> editMe(BuildContext context, WidgetRef ref, Member me) async {
  final changed = await showSheet<(String, int)>(context, builder: (_) => _MeSheet(me));
  if (changed == null || !context.mounted) return;
  await attempt(context, () => ref.read(appProvider.notifier).editMe(name: changed.$1, avatar: changed.$2));
}

class _MeSheet extends StatefulWidget {
  const _MeSheet(this.me);

  final Member me;

  @override
  State<_MeSheet> createState() => _MeSheetState();
}

class _MeSheetState extends State<_MeSheet> {
  late final _name = TextEditingController(text: widget.me.name);
  late int _avatar = widget.me.avatar;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(context.s.yourPicture),
          Field(label: context.s.yourName, controller: _name, capitals: TextCapitalization.words, formatters: [LengthLimitingTextInputFormatter(40)], onChanged: (_) => setState(() {})),
          FacePicker(_avatar, onPick: (avatar) => setState(() => _avatar = avatar)),
          const SizedBox(height: 22),
          BigButton(context.s.save, onTap: _name.text.trim().isEmpty ? null : () => Navigator.pop(context, (_name.text.trim(), _avatar))),
        ],
      );
}

RowButton _currencyRow(BuildContext context, AppState app) => RowButton(
      icon: LucideIcons.coins,
      title: context.s.currency,
      value: '${Words.currencySymbol(app.currency)} ${app.currency}',
      onTap: app.family != null && !app.isOwner ? null : () => _chooseCurrency(context),
    );

/// One tap for today's prices, and where the family shops.
class _PricesPanel extends ConsumerWidget {
  const _PricesPanel(this.family);

  final Family family;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (c, s, w) = (context.c, context.s, context.w);
    final app = ref.watch(appProvider);
    final updated = ref.watch(dataProvider.select((data) => data.prices[marketUpdated]));
    final rupees = family.currency == 'INR';
    return Column(
      children: [
        if (rupees)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(width: 48, height: 48, decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(16)), child: Icon(LucideIcons.tags, size: 23, color: c.accent)),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(updated == null ? s.pricesText : s.updatedOn(w.day(DateTime.fromMillisecondsSinceEpoch(updated.toInt()))), style: Type.body),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  BigButton(s.updatePrices, icon: LucideIcons.refreshCw, onTap: () => updatePrices(context, ref)),
                ],
              ),
            ),
          ),
        RowGroup([
          if (rupees)
            RowButton(
              icon: LucideIcons.mapPin,
              title: s.storeAndArea,
              value: [stores[family.store] ?? family.store, ?family.pincode].join(' · '),
              onTap: app.isOwner ? () => editStore(context) : null,
            ),
          if (rupees)
            RowButton(
              icon: LucideIcons.keyRound,
              title: s.priceKey,
              value: switch (app.keys['prices']) { final key? => '••••${key.hint}', _ => null },
              onTap: () => showPriceKey(context),
            ),
          _currencyRow(context, app),
        ]),
      ],
    );
  }
}

Future<void> editStore(BuildContext context) => showSheet<void>(context, builder: (_) => const _StoreSheet());

class _StoreSheet extends ConsumerStatefulWidget {
  const _StoreSheet();

  @override
  ConsumerState<_StoreSheet> createState() => _StoreSheetState();
}

class _StoreSheetState extends ConsumerState<_StoreSheet> {
  late final _family = ref.read(appProvider).family!;
  late String _store = stores.containsKey(_family.store) ? _family.store : 'JioMart';
  late final _pincode = TextEditingController(text: _family.pincode);
  bool _busy = false;
  Object? _problem;

  @override
  void dispose() {
    _pincode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = context.s;
    final ready = RegExp(r'^[1-9]\d{5}$').hasMatch(_pincode.text);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SheetTitle(s.storeAndArea),
        if (_problem case final problem?) Padding(padding: const EdgeInsets.only(bottom: 16), child: Problem(context.w.error(problem))),
        Field(
          label: s.pincode,
          controller: _pincode,
          help: s.pincodeHelp,
          keyboard: TextInputType.number,
          autofocus: _family.pincode == null,
          style: Type.title.copyWith(letterSpacing: 4),
          formatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
          autofill: const [AutofillHints.postalCode],
          onChanged: (_) => setState(() {}),
        ),
        Wrap(spacing: 8, runSpacing: 8, children: [for (final MapEntry(:key, :value) in stores.entries) Pick(value, on: key == _store, onTap: () => setState(() => _store = key))]),
        const SizedBox(height: 22),
        BigButton(
          s.save,
          busy: _busy,
          onTap: !ready
              ? null
              : () async {
                  setState(() {
                    _busy = true;
                    _problem = null;
                  });
                  try {
                    await ref.read(appProvider.notifier).editFamily({'store': _store, 'pincode': _pincode.text});
                    if (context.mounted) Navigator.pop(context);
                  } on AppError catch (error) {
                    if (mounted) setState(() => _problem = error);
                  } finally {
                    if (mounted) setState(() => _busy = false);
                  }
                },
        ),
      ],
    );
  }
}

const _currencies = [
  'INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'BDT', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EGP', 'HKD', 'HUF', 'IDR', 'ILS', 'IRR', 'JPY', //
  'KES', 'KRW', 'KWD', 'LKR', 'MMK', 'MXN', 'MYR', 'NGN', 'NOK', 'NPR', 'NZD', 'OMR', 'PHP', 'PKR', 'PLN', 'QAR', 'RON', 'RUB', 'SAR', 'SEK', //
  'SGD', 'THB', 'TRY', 'TZS', 'UAH', 'VND', 'ZAR',
];

Future<void> _chooseCurrency(BuildContext context) => showSheet<void>(
      context,
      builder: (context) => Consumer(
        builder: (context, ref, _) {
          final now = ref.watch(appProvider.select((app) => app.currency));
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SheetTitle(context.s.currency),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final code in _currencies)
                    Pick(
                      switch (NumberFormat.simpleCurrency(locale: 'en_US', name: code).currencySymbol) { final symbol when symbol == code => code, final symbol => '$symbol  $code' },
                      on: code == now,
                      onTap: () async {
                        final done = await attempt(context, () => ref.read(appProvider.notifier).setCurrency(code));
                        if (done && context.mounted) Navigator.pop(context);
                      },
                    ),
                ],
              ),
            ],
          );
        },
      ),
    );

class _AiPanel extends StatelessWidget {
  const _AiPanel(this.app);

  final AppState app;

  @override
  Widget build(BuildContext context) {
    final (c, s) = (context.c, context.s);
    final key = app.keys['ai'];
    return Press(
      onTap: () => showAiKey(context),
      child: Panel(
        child: Row(
          children: [
            Container(width: 48, height: 48, decoration: BoxDecoration(color: c.accentSoft, borderRadius: BorderRadius.circular(16)), child: Icon(LucideIcons.sparkles, size: 23, color: c.accent)),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(key == null ? s.aiKeyText : s.aiKeyOn, style: key == null ? Type.body : Type.name),
                  if (key != null)
                    Text('${aiProviders[key.provider] ?? key.provider}  ••••${key.hint}', style: Type.small.copyWith(color: c.muted))
                  else if (app.freeAi > 0)
                    Padding(padding: const EdgeInsets.only(top: 3), child: Text(s.freeAiLeft(app.freeAi), style: Type.small.copyWith(color: c.muted))),
                ],
              ),
            ),
            const SizedBox(width: 8),
            Icon(key == null ? LucideIcons.plus : LucideIcons.badgeCheck, color: c.accent),
          ],
        ),
      ),
    );
  }
}

class _Settings extends ConsumerWidget {
  const _Settings();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = context.s;
    final prefs = ref.watch(prefsProvider);
    final second = ref.watch(secondNamesProvider).value?.code;
    return RowGroup([
      RowButton(icon: LucideIcons.languages, title: s.language, value: languageOf(prefs.language).name, onTap: () => chooseLanguage(context)),
      RowButton(icon: LucideIcons.bookA, title: s.alsoNames, value: second == null ? s.none : languageOf(second).name, onTap: () => chooseSecond(context)),
      RowButton(
        icon: LucideIcons.sunMoon,
        title: s.theme,
        value: switch (prefs.theme) { ThemeMode.dark => s.dark, ThemeMode.light => s.light, ThemeMode.system => s.likePhone },
        onTap: () => showSheet<void>(
          context,
          builder: (context) => Consumer(
            builder: (context, ref, _) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SheetTitle(s.theme),
                for (final (theme, name, icon) in [
                  (ThemeMode.system, context.s.likePhone, LucideIcons.smartphone),
                  (ThemeMode.dark, context.s.dark, LucideIcons.moon),
                  (ThemeMode.light, context.s.light, LucideIcons.sun),
                ])
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Pick(name, icon: icon, on: ref.watch(prefsProvider).theme == theme, onTap: () => ref.read(prefsProvider.notifier).setTheme(theme)),
                  ),
              ],
            ),
          ),
        ),
      ),
    ]);
  }
}

class _Account extends ConsumerWidget {
  const _Account();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = context.s;
    final app = ref.watch(appProvider);
    final ways = ref.watch(signInWaysProvider).value ?? const SignInWays();
    final backend = ref.read(backendProvider);
    final guest = !(backend?.hasEmail ?? false);
    final last = app.members.length < 2;
    final notifier = ref.read(appProvider.notifier);

    return Column(
      children: [
        if (guest && ways.any)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: RowGroup([RowButton(icon: LucideIcons.shieldCheck, title: s.signIn, text: s.guestText, onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const SignInPage())))]),
          ),
        RowGroup([
          if (!guest)
            RowButton(icon: LucideIcons.logOut, title: s.signOut, text: backend?.email, onTap: () => unawaited(notifier.signOut())),
          RowButton(
            icon: LucideIcons.doorOpen,
            title: s.leaveFamily,
            danger: true,
            onTap: () async {
              if (!await confirm(context, title: '${s.leaveFamily}?', text: last ? s.lastOneText : s.leaveFamilyText, action: s.leaveFamily) || !context.mounted) return;
              await attempt(context, notifier.leave);
            },
          ),
          RowButton(
            icon: LucideIcons.userX,
            title: s.deleteAccount,
            danger: true,
            onTap: () async {
              if (!await confirm(context, title: '${s.deleteAccount}?', text: last ? '${s.deleteAccountText} ${s.lastOneText}' : s.deleteAccountText, action: s.deleteAccount) || !context.mounted) return;
              await attempt(context, notifier.deleteAccount);
            },
          ),
        ]),
      ],
    );
  }
}

class _About extends StatelessWidget {
  const _About();

  @override
  Widget build(BuildContext context) {
    final (c, s) = (context.c, context.s);
    Widget link(String text, VoidCallback onTap) => Press(
          onTap: onTap,
          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12), child: Text(text, style: Type.label.copyWith(color: c.muted))),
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
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              link(s.privacy, () => launchUrl(Uri.parse('$webAddress/privacy'), mode: LaunchMode.externalApplication)),
              link(s.licences, () => showLicensePage(context: context, applicationName: 'MonthBasket')),
            ],
          ),
        ],
      ),
    );
  }
}

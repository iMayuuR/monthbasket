import 'dart:ui' show PlatformDispatcher;

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show DateFormat, Intl, NumberFormat;

import '../core/catalog.dart';
import '../core/estimates.dart';
import '../core/months.dart';
import '../core/price_book.dart';
import '../core/quantity.dart';
import '../data/app.dart';
import '../data/models.dart';
import '../l10n/languages.dart';
import '../l10n/names.dart';
import '../l10n/strings.dart';
import 'prefs.dart';
import 'widgets.dart' show categoryArt;

/// How things are written in the chosen language: items, amounts, money and dates. Digits are always 0 to 9, because
/// that is what stands on the packs and price tags.
class Words {
  Words({required this.s, required this.code, this.names = ItemNames.none, this.second, this.currency = 'INR'});

  final S s;
  final String code;
  final ItemNames names;

  /// The other language that items are shown in.
  final ItemNames? second;
  final String currency;

  // Items -------------------------------------------------------------------

  String _nameIn(ItemNames names, num? id, String local, String english) {
    final either = english.isEmpty ? local : english;
    if (names.code == 'en') return either;
    if (names.code == 'mr') return local.isEmpty ? english : local;
    // A translation only fits an item that the family did not change into something else.
    if (baseItem(id) case final base? when base.key == priceKey(localName: local, englishName: english)) return names.byId[id] ?? either;
    return languageOf(names.code).indian && local.isNotEmpty ? local : either;
  }

  String name(ListItem item) => _nameIn(names, item.catalogId, item.localName, item.englishName);
  String nameOf(CatalogItem item) => _nameIn(names, item.id, item.localName, item.englishName);

  /// The name in the other language, where it says something new.
  String? otherName(ListItem item) => _other(item.catalogId, item.localName, item.englishName);
  String? otherNameOf(CatalogItem item) => _other(item.id, item.localName, item.englishName);
  String? _other(num? id, String local, String english) {
    final second = this.second;
    if (second == null) return null;
    final other = _nameIn(second, id, local, english);
    return other.toLowerCase() == _nameIn(names, id, local, english).toLowerCase() ? null : other;
  }

  late final _categories = s.categories.split('|');
  String category(String name) => switch (categories.indexOf(name)) { -1 => name, final i => _categories[i] };

  // Amounts -----------------------------------------------------------------

  late final _units = [for (final unit in s.units.split('|')) unit.split(',')];

  String unit(UnitWord unit, num amount) {
    final forms = _units[unit.index];
    if (forms.length == 1) return forms.first;
    if (forms.length == 2) return Intl.pluralLogic(amount, locale: _intl, one: forms[0], other: forms[1]);
    final (one, two, few, many) = forms.length == 4 ? (forms[0], forms[1], forms[2], forms[3]) : (forms[0], null, forms[1], forms[2]);
    // Slavic languages say "1.5 packs" with the word for a few.
    return Intl.pluralLogic(amount, locale: _intl, one: one, two: two, few: few, many: many, other: amount == amount.roundToDouble() ? many : few);
  }

  String quantity(String? text) => showQuantity(text, unit);

  /// "kg" of "70 per kg".
  String perUnit(PriceUnit per) => unit(switch (per) {
        PriceUnit.kg => UnitWord.kg,
        PriceUnit.litre => UnitWord.litre,
        PriceUnit.piece => UnitWord.piece,
        PriceUnit.sack => UnitWord.sack,
      }, 1);

  // Money -------------------------------------------------------------------

  static final _formats = <String, (NumberFormat, NumberFormat)>{};

  String money(num amount) {
    final (whole, cents) = _formats[currency] ??= _formatsOf(currency);
    final isWhole = amount.abs() >= 100 || (amount - amount.roundToDouble()).abs() < 0.005;
    return _inOnePiece((isWhole ? whole : cents).format(amount));
  }

  /// Without paise, for estimates.
  String round(num amount) => _inOnePiece((_formats[currency] ??= _formatsOf(currency)).$1.format(amount));

  /// Among words that run from right to left, the sign of the currency would jump to the other side of the number.
  String _inOnePiece(String money) => const {'ar', 'fa', 'he', 'ks', 'sd', 'ur'}.contains(code) ? '\u2066$money\u2069' : money;

  static (NumberFormat, NumberFormat) _formatsOf(String currency) {
    final locale = currency == 'INR' ? 'en_IN' : 'en_US';
    final symbol = currencySymbol(currency);
    final gap = RegExp(r'[A-Za-z]$').hasMatch(symbol) ? '\u00A0' : '';
    final digits = NumberFormat.simpleCurrency(locale: 'en_US', name: currency).decimalDigits ?? 2;
    return (
      NumberFormat.currency(locale: locale, symbol: '$symbol$gap', decimalDigits: 0),
      NumberFormat.currency(locale: locale, symbol: '$symbol$gap', decimalDigits: digits),
    );
  }

  static String currencySymbol(String currency) => NumberFormat.simpleCurrency(locale: 'en_US', name: currency).currencySymbol;

  String get symbol => currencySymbol(currency);

  /// What an estimate rests on.
  String source(EstimateSource source) => switch (source) {
        EstimateSource.typed => s.yourPrice,
        EstimateSource.bill => s.billPrice,
        EstimateSource.market => s.marketPrice,
        EstimateSource.guess => s.roughPrice,
        EstimateSource.unknown => s.noPrice,
      };

  // Dates -------------------------------------------------------------------

  /// The name that the intl package knows this language by.
  late final String _intl = Intl.verifiedLocale(code == 'zh_Hant' ? 'zh_TW' : nearest(code), DateFormat.localeExists, onFailure: (_) => 'en')!;

  /// English has more than one way to write a date. Only Americans put the month first.
  late final String _dates = _intl != 'en' ? _intl : switch (currency) { 'INR' => 'en_IN', 'USD' || 'CAD' || 'PHP' => 'en_US', _ => 'en_GB' };

  String _date(DateFormat format, DateTime date) => (format..useNativeDigits = false).format(date);

  /// "January 2027"
  String month(String key) {
    final date = monthDate(key);
    final own = monthNames[code];
    return own == null ? _capital(_date(DateFormat.yMMMM(_dates), date)) : '${own[date.month - 1]} ${date.year}';
  }

  /// "January", with the year when it is another one.
  String monthName(String key) {
    final date = monthDate(key);
    final near = date.year == now().year || (date.year == now().year + 1 && date.month < 7);
    return near ? (monthNames[code]?.elementAt(date.month - 1) ?? _date(DateFormat.LLLL(_dates), date)) : month(key);
  }

  /// "Jan", for a chart.
  String shortMonth(String key) => monthNames[code]?.elementAt(monthDate(key).month - 1) ?? _capital(_date(DateFormat.LLL(_dates), monthDate(key)));

  /// "1 Jan", with the year when it is another one.
  String day(DateTime date) {
    final own = monthNames[code];
    final sameYear = date.year == now().year;
    if (own != null) return '${date.day} ${own[date.month - 1]}${sameYear ? '' : ' ${date.year}'}';
    return _date(sameYear ? DateFormat.MMMd(_dates) : DateFormat.yMMMd(_dates), date);
  }

  static String _capital(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);

  // Problems ----------------------------------------------------------------

  String error(Object error) => switch (error is AppError ? error.code : 'server') {
        'offline' => s.errorOffline,
        'wrong_code' => s.errorFamilyCode,
        'too_many_tries' => s.errorTooManyTries,
        'family_full' => s.errorFamilyFull,
        'bad_key' || 'unknown_provider' => s.errorBadKey,
        'no_key' => s.errorNoKey,
        'limit' => s.errorLimit,
        'quota' => s.errorQuota,
        'ai_failed' => s.errorAi,
        'nothing_found' => s.errorNothingFound,
        'not_a_bill' => s.notABill,
        'no_pincode' => s.errorPincode,
        'name_missing' => s.errorName,
        'owner_only' => s.errorOwnerOnly,
        'too_big' || 'bad_file' => s.errorTooBig,
        _ => s.errorServer,
      };
}

/// The picture of an item, or of its aisle. Everything in the price book has one.
String artOf(String key, String category) =>
    aliasesFor(key).isNotEmpty ? key : categoryArt(categories.contains(category) ? category : 'Other');

/// The family of the web app writes its list in Marathi. Others get the other language of their phone.
final secondNamesProvider = FutureProvider<ItemNames?>((ref) async {
  final (language, chosen) = ref.watch(prefsProvider.select((prefs) => (prefs.language, prefs.second)));
  final family = ref.watch(appProvider.select((app) => app.family?.id));
  final code = chosen ?? _guessSecond(language, family);
  return code.isEmpty || code == language ? null : loadNames(code);
});

String _guessSecond(String language, String? family) {
  if (family == 'default_user') return language == 'mr' ? 'en' : 'mr';
  if (language != 'en') return 'en';
  final phone = PlatformDispatcher.instance.locales.map(codeOf);
  return phone.firstWhere((code) => code != 'en' && (code == 'mr' || namedLanguages.contains(code)), orElse: () => '');
}

class WordsScope extends ConsumerWidget {
  const WordsScope({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) => _Words(
        Words(
          s: S.of(context),
          code: codeOf(Localizations.localeOf(context)),
          names: ItemNames.of(context),
          second: ref.watch(secondNamesProvider).value,
          currency: ref.watch(appProvider.select((app) => app.currency)),
        ),
        child: child,
      );
}

class _Words extends InheritedWidget {
  const _Words(this.words, {required super.child});

  final Words words;

  @override
  bool updateShouldNotify(_Words old) =>
      old.words.code != words.code || old.words.names != words.names || old.words.second != words.second || old.words.currency != words.currency;
}

extension Written on BuildContext {
  Words get w => dependOnInheritedWidgetOfExactType<_Words>()!.words;
}

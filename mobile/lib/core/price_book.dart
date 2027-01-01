import 'catalog_data.dart';

/// Prices in Indian rupees. A family that shops in another currency gets its prices only from its own bills.
class UnitPrice {
  const UnitPrice({this.perBase, this.perPack, this.pack, this.perSack});

  /// Per kg or per litre.
  final double? perBase;

  /// Per pack or piece.
  final double? perPack;

  /// Size of one pack in kg or litres.
  final double? pack;

  /// Per गोण (sack).
  final double? perSack;
}

class BookEntry {
  const BookEntry(this.key, this.price, this.aliases);

  final String key;
  final UnitPrice price;
  final String aliases;
}

final _notWord = RegExp(r'[^\p{L}\p{M}\d]+', unicode: true);

/// Names that only differ in short and long vowel signs, which handwriting and typing mix up, become equal.
String normalizeName(String name) => composeNukta(name.toLowerCase())
    .replaceAll('ी', 'ि')
    .replaceAll('ू', 'ु')
    .replaceAll('ँ', 'ं')
    .replaceAll(_notWord, ' ')
    .trim();

const _nukta = {
  '\u0958': 'क\u093C', '\u0959': 'ख\u093C', '\u095A': 'ग\u093C', '\u095B': 'ज\u093C',
  '\u095C': 'ड\u093C', '\u095D': 'ढ\u093C', '\u095E': 'फ\u093C', '\u095F': 'य\u093C',
  'न\u093C': '\u0929', 'र\u093C': '\u0931', 'ळ\u093C': '\u0934',
};

/// Devanagari letters with a dot can be typed in two ways. This picks the one that Unicode calls normal.
String composeNukta(String text) {
  if (!text.contains('\u093C') && !text.contains(RegExp('[\u0958-\u095F]'))) return text;
  _nukta.forEach((from, to) => text = text.replaceAll(from, to));
  return text;
}

final _aliases = [
  for (final entry in priceBook)
    for (final alias in entry.aliases.split('|')) (alias: normalizeName(alias), entry: entry),
];

BookEntry? _findInName(String? name) {
  if (name == null || name.isEmpty) return null;
  final text = ' ${normalizeName(name)} ';
  var best = -1;
  BookEntry? found;
  for (final (:alias, :entry) in _aliases) {
    final position = text.lastIndexOf(' $alias ');
    if (position == -1) continue;
    // The longest phrase wins ("coconut oil" over "coconut"). On a tie the later word does, because English
    // puts the noun last ("milk biscuit").
    final score = alias.split(' ').length * 10000 + alias.length * 100 + position;
    if (score > best) (best, found) = (score, entry);
  }
  return found;
}

final _found = <String, BookEntry?>{};

/// The family's own name is the one it trusts, so it is tried first.
BookEntry? findInBook({String localName = '', String englishName = ''}) =>
    _found.putIfAbsent('$localName|$englishName', () => _findInName(localName) ?? _findInName(englishName));

/// Stable identity for what is known about prices. Catalog ids change, names do not.
String priceKey({String localName = '', String englishName = ''}) =>
    findInBook(localName: localName, englishName: englishName)?.key ??
    'name:${normalizeName(englishName.isNotEmpty ? englishName : localName)}';

const _fallback = UnitPrice(perPack: 80, pack: 0.5);

UnitPrice categoryPrice(String category) => categoryPrices[category] ?? _fallback;

/// Every name the price book knows an item by, for search.
List<String> aliasesFor(String key) => _aliasesByKey[key] ?? const [];
final _aliasesByKey = {for (final entry in priceBook) entry.key: entry.aliases.split('|')};

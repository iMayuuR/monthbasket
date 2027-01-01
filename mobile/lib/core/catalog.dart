import 'catalog_data.dart';
import 'price_book.dart';
import 'quantity.dart';

const categories = [
  'Grains', 'Pulses', 'Spices', 'Oils', 'Dairy', 'Snacks', 'Beverages', //
  'Vegetables', 'Fruits', 'Personal Care', 'Household', 'Other',
];

/// An item every household starts with. The web app's tool/catalog.mjs writes the list.
class BaseItem {
  const BaseItem(this.id, this.localName, this.englishName, this.category, this.quantity);

  final int id;

  /// The Marathi name, which the web app shows.
  final String localName;
  final String englishName;
  final String category;
  final String quantity;
}

/// Something a family can put on its list: a built-in item, one it changed, or one of its own.
class CatalogItem {
  const CatalogItem({
    required this.id,
    required this.localName,
    required this.englishName,
    required this.category,
    this.quantity = '',
    this.quantities = const [],
    this.hidden = false,
  });

  CatalogItem.base(BaseItem item)
      : this(
          id: item.id,
          localName: item.localName,
          englishName: item.englishName,
          category: item.category,
          quantity: item.quantity,
        );

  factory CatalogItem.fromJson(num id, Map<String, Object?> json) {
    final quantities = json['suggestedQuantities'];
    return CatalogItem(
      id: id,
      localName: json['marathiName'] as String? ?? '',
      englishName: json['englishName'] as String? ?? '',
      category: json['category'] as String? ?? 'Other',
      quantity: json['typicalQuantity'] as String? ?? '',
      quantities: quantities is List ? quantities.whereType<String>().toList() : const [],
      hidden: json['hidden'] == true,
    );
  }

  final num id;
  final String localName;
  final String englishName;
  final String category;

  /// How much a household usually buys.
  final String quantity;
  final List<String> quantities;
  final bool hidden;

  bool get isBase => _baseById.containsKey(id);

  /// What price and picture belong to it.
  String get key => priceKey(localName: localName, englishName: englishName);

  Map<String, Object?> toJson() => {
        'marathiName': localName,
        'englishName': englishName,
        'category': category,
        'typicalQuantity': quantity,
        if (quantities.isNotEmpty) 'suggestedQuantities': quantities,
        'hidden': hidden,
      };

  CatalogItem copyWith({String? localName, String? englishName, String? category, String? quantity, bool? hidden}) => CatalogItem(
        id: id,
        localName: localName ?? this.localName,
        englishName: englishName ?? this.englishName,
        category: category ?? this.category,
        quantity: quantity ?? this.quantity,
        quantities: quantities,
        hidden: hidden ?? this.hidden,
      );
}

final _baseById = {for (final item in baseItems) item.id: CatalogItem.base(item)};

CatalogItem? baseItem(num? id) => _baseById[id];

String _plain(String name) => name.trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');

bool sameItem(CatalogItem a, CatalogItem b) {
  final (al, bl, ae, be) = (_plain(a.localName), _plain(b.localName), _plain(a.englishName), _plain(b.englishName));
  return (al.isNotEmpty && al == bl) || (ae.isNotEmpty && ae == be);
}

/// The built-in items with the family's changes: edited, hidden and new ones.
List<CatalogItem> applyOverlay(Map<String, CatalogItem> overlay) {
  final own = overlay.values.where((item) => !item.isBase).toList();
  final names = {for (final item in own) ...[_plain(item.localName), 'e:${_plain(item.englishName)}']}..removeAll({'', 'e:'});
  return [
    for (final base in _baseById.values)
      if (overlay['${base.id}'] ?? base case final item
          // The family may have added an item before it became a built-in one. Theirs is kept.
          when !names.contains(_plain(item.localName)) && !names.contains('e:${_plain(item.englishName)}'))
        item,
    ...own,
  ].where((item) => !item.hidden).toList();
}

/// Categories in store order, with unknown ones last.
List<String> sortCategories(Iterable<String> names) {
  int rank(String name) => switch (categories.indexOf(name)) { -1 => categories.length, final i => i };
  return names.toSet().toList()
    ..sort((a, b) => rank(a) != rank(b) ? rank(a) - rank(b) : a.compareTo(b));
}

/// Amounts people usually pick from, by category.
const _amounts = {
  'Grains': ['250 gm', '500 gm', '1 kg', '2 kg', '5 kg', '10 kg'],
  'Pulses': ['250 gm', '500 gm', '1 kg', '2 kg', '4 kg'],
  'Spices': ['50 gm', '100 gm', '250 gm', '500 gm', '1 kg', '2 kg'],
  'Dairy': ['200 ml', '500 ml', '1 litre', '2 litre', '250 gm', '500 gm'],
  'Snacks': ['100 gm', '250 gm', '500 gm', '1 packet', '2 packets', '4 packets'],
  'Beverages': ['100 gm', '250 gm', '500 gm', '1 kg', '1 packet', '2 packets'],
  'Oils': ['500 ml', '1 litre', '2 litre', '5 litre', '500 gm', '1 kg'],
  'Vegetables': ['250 gm', '500 gm', '1 kg', '2 kg', '1 piece', '1 bunch'],
  'Fruits': ['500 gm', '1 kg', '2 kg', '6 pieces', '1 dozen', '2 dozen'],
  'Personal Care': ['1 piece', '2 pieces', '3 pieces', '4 pieces', '1 packet', '2 packets'],
  'Household': ['1 piece', '2 pieces', '4 pieces', '1 packet', '500 ml', '1 kg'],
};
const _otherAmounts = ['1 piece', '2 pieces', '1 packet', '2 packets', '500 gm', '1 kg'];
const _sacks = ['1 गोण', '2 गोण', '3 गोण'];

/// Rice is the one item families buy so differently, by the kilo or by the sack, that the built-in amount
/// fits only some of them. [recent] is what this family took before, newest first.
String usualQuantity(CatalogItem item, List<String> recent) {
  if (recent.isNotEmpty) return recent.first;
  if (item.quantity.contains('गोण')) return '5 kg';
  return item.quantity.isEmpty ? '1 piece' : item.quantity;
}

/// Up to ten amounts to pick from: the family's own first choice, sorted from small to large.
List<String> quantityOptions(CatalogItem item, List<String> recent) {
  final picked = {
    ...recent.take(4),
    if (!item.quantity.contains('गोण') && item.quantity.isNotEmpty) item.quantity,
    ...item.quantities,
    ...?_amounts[item.category],
    if (!_amounts.containsKey(item.category)) ..._otherAmounts,
    if (item.quantity.contains('गोण') || recent.any((quantity) => quantity.contains('गोण'))) ..._sacks,
  }.take(10).indexed.toList();
  (int, double) size(String text) {
    final read = readQuantity(text);
    if (read == null) return (9, 0);
    // Packs come after weights, so that "1 piece" does not stand between 500 gm and 1 kg.
    final order = switch (read.unit) { PriceUnit.kg || PriceUnit.litre => 0, PriceUnit.piece => 1, PriceUnit.sack => 2 };
    return (order, read.amount);
  }

  picked.sort((a, b) {
    final (x, y) = (size(a.$2), size(b.$2));
    return x.$1 != y.$1 ? x.$1 - y.$1 : (x.$2 != y.$2 ? x.$2.compareTo(y.$2) : a.$1 - b.$1);
  });
  return [for (final (_, text) in picked) text];
}

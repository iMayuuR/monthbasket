import '../core/catalog.dart';
import '../core/estimates.dart';
import '../core/price_book.dart';
import '../core/quantity.dart';

typedef Json = Map<String, Object?>;

/// The time, which tests can set.
DateTime Function() now = DateTime.now;

/// Two ids made at the same moment must still differ.
int newId() {
  final id = now().microsecondsSinceEpoch;
  return _lastId = id > _lastId ? id : _lastId + 1;
}

int _lastId = 0;

/// One thing on a month's list. It wraps the saved JSON, so that fields of the web app, or of a newer version of
/// this app, survive a change made here.
extension type const ListItem(Json json) {
  factory ListItem.of(CatalogItem item, {required String quantity, String? by, String? note}) => ListItem({
        'id': newId(),
        'catalogItemId': item.id,
        'marathiName': item.localName,
        'name': item.englishName,
        'category': item.category,
        'quantity': quantity,
        'checked': false,
        'addedAt': '${now().toUtc().toIso8601String().substring(0, 23)}Z',
        'addedBy': ?by,
        'note': ?note,
      });

  num get id => json['id'] as num? ?? 0;
  num? get catalogId => json['catalogItemId'] as num?;
  String get localName => json['marathiName'] as String? ?? '';
  String get englishName => json['name'] as String? ?? '';
  String get category => json['category'] as String? ?? 'Other';
  String get quantity => json['quantity'] as String? ?? '';

  /// Typed for this entry alone, per kg, litre or piece.
  num? get price => json['price'] as num?;
  bool get checked => json['checked'] == true;
  String get addedAt => json['addedAt'] as String? ?? '';
  String? get addedBy => json['addedBy'] as String?;

  /// A brand, or anything else the shopper should know.
  String get note => json['note'] as String? ?? '';

  /// The shopper looked for it and the store had none.
  bool get missing => json['missing'] == true;

  String get key => priceKey(localName: localName, englishName: englishName);

  Estimate estimate(Prices prices) => prices.estimate(
        localName: localName, englishName: englishName, category: category, //
        quantity: quantity, price: price, catalogId: catalogId,
      );
}

extension type const BillLine(Json json) {
  factory BillLine.of({required String name, String quantity = '1', num amount = 0, ListItem? item}) =>
      BillLine({'id': '${newId()}', 'itemKey': ''}).changed(name: name, quantity: quantity, amount: amount).forItem(item);

  String get id => '${json['id']}';
  String get name => json['name'] as String? ?? '';
  String get quantity => json['quantity'] as String? ?? '1';
  num get amount => json['amount'] as num? ?? 0;

  /// The list entry this line was bought for, if any.
  num? get itemId => json['itemId'] as num?;
  String get itemKey => json['itemKey'] as String? ?? '';

  /// What the app expected the list entry to cost, frozen when the bill was saved.
  num? get estimated => json['estimated'] as num?;

  BillLine changed({String? name, String? quantity, num? amount}) =>
      BillLine({...json, 'name': name ?? this.name, 'quantity': quantity ?? this.quantity, 'amount': amount ?? this.amount});

  BillLine forItem(ListItem? item) => BillLine({...json}..remove('itemId')..addAll({'itemId': ?item?.id}));

  /// Ready to save: with the price key, and the rate that lets families in one area share what things cost.
  BillLine finished(ListItem? item, Prices prices) {
    final price = observePrice(quantity, amount);
    final key = item?.key ?? priceKey(englishName: name);
    final perPack = price?.perBase == null;
    final rate = perPack ? price?.perPack : price?.perBase;
    return BillLine({
      ...json,
      'itemKey': key,
      if (item != null) 'estimated': _round(item.estimate(prices).total),
      if (rate != null) ...{'per': perPack ? 'pack' : 'kg', 'rate': _round(rate)},
    });
  }

  static double _round(num value) => (value * 100).roundToDouble() / 100;
}

extension type const Bill(Json json) {
  factory Bill.of({required String id, required String month, required String store, required String date, required num total, required List<BillLine> lines}) => Bill({
        'id': id,
        'monthKey': month,
        'store': store,
        'date': date,
        'total': total,
        'lines': [for (final line in lines) line.json],
        'createdAt': now().toUtc().toIso8601String(),
      });

  String get id => json['id'] as String? ?? '';
  String get month => json['monthKey'] as String? ?? '';
  String get store => json['store'] as String? ?? '';
  String get date => json['date'] as String? ?? '';
  num get total => json['total'] as num? ?? 0;
  List<BillLine> get lines => [for (final line in json['lines'] as List? ?? const []) BillLine((line as Map).cast())];
}

class MonthList {
  const MonthList({this.items = const [], this.budget});

  factory MonthList.fromJson(Json json) => MonthList(
        items: [for (final item in json['items'] as List? ?? const []) ListItem((item as Map).cast())],
        budget: json['budget'] as num?,
      );

  final List<ListItem> items;
  final num? budget;

  Json toJson() => {'items': [for (final item in items) item.json], 'budget': budget};
}

/// Everything a family shares.
class FamilyData {
  const FamilyData({this.months = const {}, this.prices = const {}, this.catalog = const {}, this.bills = const {}});

  final Map<String, MonthList> months;
  final Map<String, num> prices;

  /// The family's changes to the built-in items, by item id.
  final Map<String, CatalogItem> catalog;
  final Map<String, Bill> bills;
}

class Family {
  const Family({required this.id, this.name = '', this.code = '', this.store = 'JioMart', this.pincode, this.currency = 'INR', this.plan = 'free'});

  factory Family.fromJson(Json json) => Family(
        id: json['id'] as String,
        name: json['name'] as String? ?? '',
        code: json['code'] as String? ?? '',
        store: json['store'] as String? ?? 'JioMart',
        pincode: json['pincode'] as String?,
        currency: json['currency'] as String? ?? 'INR',
        plan: json['plan'] as String? ?? 'free',
      );

  final String id;
  final String name;
  final String code;
  final String store;
  final String? pincode;
  final String currency;
  final String plan;
}

class Member {
  const Member({required this.id, required this.name, this.avatar = 0, this.owner = false, this.guest = false});

  factory Member.fromJson(Json json) => Member(
        id: json['id'] as String,
        name: json['name'] as String? ?? '',
        avatar: (json['avatar'] as num? ?? 0).toInt(),
        owner: json['owner'] == true,
        guest: json['guest'] == true,
      );

  final String id;
  final String name;
  final int avatar;
  final bool owner;

  /// Joined with only a name, so there is no email to sign in with on another phone.
  final bool guest;
}

/// A key the family shares. Only the server can read the key itself.
typedef SharedKey = ({String provider, String hint});

/// Something the app could not do. The screens turn [code] into words.
class AppError implements Exception {
  const AppError(this.code);

  final String code;

  @override
  String toString() => 'AppError($code)';
}

/// "2 x 500 gm" from what a bill or a list photo said.
String packsOf(num packs, String size) => packs == 1 ? size : '${plainNumber(packs)} x $size';

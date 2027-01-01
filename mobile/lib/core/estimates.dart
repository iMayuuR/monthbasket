import 'catalog.dart';
import 'price_book.dart';
import 'quantity.dart';

/// What things cost, in the order of what the family can trust: a price someone typed, its own bills, market
/// prices, then the price book. The web app's lib/pricing/bills.ts and market.ts give the same answers.

const _one = Quantity(PriceUnit.piece, 1, 1);

Quantity quantityOf(String? text) => readQuantity(text) ?? _one;

class BillPrice {
  const BillPrice({required this.key, required this.date, required this.quantity, required this.amount});

  final String key;

  /// "2026-06-04"
  final String date;
  final String quantity;

  /// Paid for the whole line.
  final num amount;
}

class LearnedPrice extends UnitPrice {
  const LearnedPrice({super.perBase, super.perPack, super.pack, super.perSack, required this.lastBought, required this.timesBought, required this.history});

  final String lastBought;
  final int timesBought;

  /// What was paid each time, newest first.
  final List<({String date, UnitPrice price})> history;
}

UnitPrice? observePrice(String quantity, num amount) {
  final bought = quantityOf(quantity);
  if (amount <= 0 || bought.amount <= 0) return null;
  return switch (bought.unit) {
    PriceUnit.sack => UnitPrice(perSack: amount / bought.amount),
    PriceUnit.piece => UnitPrice(perPack: amount / bought.amount),
    _ => UnitPrice(perBase: amount / bought.amount, perPack: amount / bought.packs, pack: bought.amount / bought.packs),
  };
}

/// Latest bill counts most; older ones soften a one-off offer.
const _weights = [0.6, 0.3, 0.1];

double? _weighted(Iterable<double?> values) {
  final used = values.nonNulls.take(_weights.length).toList();
  if (used.isEmpty) return null;
  var (sum, weight) = (0.0, 0.0);
  for (final (i, value) in used.indexed) {
    sum += value * _weights[i];
    weight += _weights[i];
  }
  return sum / weight;
}

/// Everything the bills say about prices. Deleting a bill un-learns it.
Map<String, LearnedPrice> learnPrices(Iterable<BillPrice> lines) {
  final seen = <String, List<({String date, UnitPrice price})>>{};
  for (final line in lines) {
    final price = observePrice(line.quantity, line.amount);
    if (price != null) (seen[line.key] ??= []).add((date: line.date, price: price));
  }
  return seen.map((key, history) {
    // List.sort may swap equal days, and then a price would jump about.
    final sorted = history.indexed.toList()
      ..sort((a, b) => b.$2.date != a.$2.date ? b.$2.date.compareTo(a.$2.date) : a.$1 - b.$1);
    final prices = [for (final (_, entry) in sorted) entry];
    // Pack prices only compare within one pack size, so trust the latest size.
    final pack = prices.map((entry) => entry.price.pack).nonNulls.firstOrNull;
    return MapEntry(
      key,
      LearnedPrice(
        perBase: _weighted(prices.map((entry) => entry.price.perBase)),
        perPack: _weighted(prices.where((entry) => entry.price.pack == pack || entry.price.pack == null).map((entry) => entry.price.perPack)),
        pack: pack,
        perSack: _weighted(prices.map((entry) => entry.price.perSack)),
        lastBought: prices.first.date,
        timesBought: prices.length,
        history: prices,
      ),
    );
  });
}

enum EstimateSource { typed, bill, market, guess, unknown }

class Estimate {
  const Estimate(this.total, this.rate, this.unit, this.source);

  final double total;

  /// Price per [unit].
  final double rate;
  final PriceUnit unit;
  final EstimateSource source;
}

/// An assumed sack size, for a rough estimate until a real sack price is known.
const _kgPerSack = 25;

double? unitRate(Quantity quantity, UnitPrice price) => switch (quantity.unit) {
      PriceUnit.sack => price.perSack ?? (price.perBase == null ? null : price.perBase! * _kgPerSack),
      PriceUnit.piece => price.perPack ?? (price.perBase == null || price.pack == null ? null : price.perBase! * price.pack!),
      _ => price.perBase ?? (price.perPack == null || price.pack == null ? null : price.perPack! / price.pack!),
    };

/// Where market prices live among the family's typed ones, so that every phone and the web app get them.
String marketKey(String key, {required bool perPack}) => 'market:${perPack ? 'pack' : 'kg'}:$key';
const marketUpdated = 'market:updated';

/// True when an item is priced by the piece or packet, false when by weight or volume.
bool pricedPerPack(CatalogItem item) {
  final book = findInBook(localName: item.localName, englishName: item.englishName);
  if (book != null) return book.price.perBase == null;
  return quantityOf(item.quantity).unit == PriceUnit.piece;
}

/// A sack rate is kept apart from the same item's rate per kg.
String typedKey(num catalogId, String? quantity) => quantityOf(quantity).unit == PriceUnit.sack ? '$catalogId:sack' : '$catalogId';

/// Nothing costs a few paise per kg or litre. Such a rate was typed to make up for a wrong quantity.
bool believable(num rate, PriceUnit unit) => rate == 0 || rate >= 1 || (unit != PriceUnit.kg && unit != PriceUnit.litre);

class Prices {
  const Prices({this.learned = const {}, this.saved = const {}, this.rupees = true});

  final Map<String, LearnedPrice> learned;

  /// Rates the family typed, by [typedKey], and market prices, by [marketKey].
  final Map<String, num> saved;

  /// The price book and market prices are in rupees. A family elsewhere starts with what it types and its bills.
  final bool rupees;

  /// The market price, or else the starting price. Null when neither is known.
  UnitPrice? market({String localName = '', String englishName = '', String category = ''}) {
    final book = findInBook(localName: localName, englishName: englishName)?.price;
    final key = priceKey(localName: localName, englishName: englishName);
    final perBase = saved[marketKey(key, perPack: false)]?.toDouble();
    final perPack = saved[marketKey(key, perPack: true)]?.toDouble();
    if (perBase == null && perPack == null) return book;
    return UnitPrice(
      pack: book?.pack ?? categoryPrice(category).pack,
      perBase: perBase ?? book?.perBase,
      perPack: perPack ?? book?.perPack,
      // Shops online don't sell the family's sack, so its price moves in step with the price per kg.
      perSack: book?.perSack != null && book?.perBase != null && perBase != null
          ? (book!.perSack! * perBase / book.perBase! / 10).round() * 10
          : book?.perSack,
    );
  }

  Estimate estimate({String localName = '', String englishName = '', String category = '', String? quantity, num? price, num? catalogId}) {
    final amount = quantityOf(quantity);
    Estimate result(double rate, EstimateSource source) => Estimate(rate * amount.amount, rate, amount.unit, source);

    final typed = price ?? saved[typedKey(catalogId ?? -1, quantity)];
    if (typed != null && believable(typed, amount.unit)) return result(typed.toDouble(), EstimateSource.typed);

    final isSack = amount.unit == PriceUnit.sack;
    final book = rupees ? market(localName: localName, englishName: englishName, category: category) : null;
    final bought = learned[priceKey(localName: localName, englishName: englishName)];
    // A known sack price beats one worked out from a bill's price per kg.
    if (bought != null && !(isSack && bought.perSack == null && book?.perSack != null)) {
      final rate = unitRate(
        amount,
        UnitPrice(perBase: bought.perBase, perPack: bought.perPack, pack: bought.pack ?? book?.pack, perSack: bought.perSack),
      );
      if (rate != null) return result(rate, isSack && bought.perSack == null ? EstimateSource.guess : EstimateSource.bill);
    }
    if (!rupees) return result(0, EstimateSource.unknown);

    final bookRate = book == null ? null : unitRate(amount, book);
    if (bookRate != null) return result(bookRate, isSack && book!.perSack == null ? EstimateSource.guess : EstimateSource.market);
    return result(unitRate(amount, categoryPrice(category)) ?? 0, EstimateSource.guess);
  }
}

/// Far enough from the expected price that the scan probably misread something.
bool looksWrong({required String name, required String quantity, required num amount}) {
  final seen = observePrice(quantity, amount);
  final book = findInBook(englishName: name);
  if (seen == null || book == null) return false;
  final bought = quantityOf(quantity);
  final (actual, expected) = (unitRate(bought, seen), unitRate(bought, book.price));
  if (actual == null || expected == null || actual == 0 || expected == 0) return false;
  return actual > expected * 4 || actual < expected / 4;
}

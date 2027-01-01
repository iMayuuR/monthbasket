import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:monthbasket/core/estimates.dart';
import 'package:monthbasket/core/price_book.dart';
import 'package:monthbasket/core/quantity.dart';

/// Both apps show the same list, so they must agree on what it costs. tool/web_answers.mjs asks the web app.
void main() {
  final answers = jsonDecode(File('test/web_answers.json').readAsStringSync()) as Map<String, dynamic>;
  const units = {PriceUnit.kg: 'kg', PriceUnit.litre: 'litre', PriceUnit.piece: 'piece', PriceUnit.sack: 'गोण'};
  const sources = {
    EstimateSource.typed: 'manual', EstimateSource.bill: 'bill', //
    EstimateSource.market: 'market', EstimateSource.guess: 'guess',
  };
  double round(num value) => (value * 1e6).round() / 1e6;

  test('quantities', () {
    for (final [text, read, tidy] in (answers['quantities'] as List).cast<List>()) {
      final mine = readQuantity(text as String);
      expect(mine == null ? null : [units[mine.unit], round(mine.amount), round(mine.packs)], read, reason: '"$text"');
      expect(tidyQuantity(text), tidy);
    }
    for (final [name, size] in (answers['packSizes'] as List).cast<List>()) {
      expect(packSizeFromName(name as String), size);
    }
  });

  test('names', () {
    for (final [local, english, key, plain] in (answers['keys'] as List).cast<List<dynamic>>()) {
      expect(priceKey(localName: local as String, englishName: english as String), key);
      expect(normalizeName(local.isEmpty ? english : local), plain);
    }
  });

  test('prices', () {
    final learned = learnPrices([
      for (final bill in (answers['bills'] as List).cast<Map<String, dynamic>>())
        for (final line in (bill['lines'] as List).cast<Map<String, dynamic>>())
          BillPrice(key: line['itemKey'] as String, date: bill['date'] as String, quantity: line['quantity'] as String, amount: line['amount'] as num),
    ]);
    final contexts = {
      'none': const Prices(),
      'bills': Prices(learned: learned),
      'all': Prices(learned: learned, saved: (answers['saved'] as Map).cast<String, num>()),
    };
    for (final [entry as Map, expected as Map] in (answers['estimates'] as List).cast<List>()) {
      contexts.forEach((name, prices) {
        final mine = prices.estimate(
          localName: entry['marathiName'] as String? ?? '', englishName: entry['name'] as String? ?? '', category: entry['category'] as String? ?? '',
          quantity: entry['quantity'] as String?, price: entry['price'] as num?, catalogId: entry['catalogItemId'] as num?,
        );
        expect([round(mine.total), round(mine.rate), units[mine.unit], sources[mine.source]], expected[name], reason: '$entry, $name');
      });
    }
    for (final [name, quantity, amount, wrong] in (answers['looksWrong'] as List).cast<List>()) {
      expect(looksWrong(name: name as String, quantity: quantity as String, amount: amount as num), wrong, reason: name);
    }
  });
}

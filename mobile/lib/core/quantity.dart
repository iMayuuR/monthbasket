/// Reads the quantities people actually write on a grocery list: "500 gm", "2 x 500 g", "अर्धा", "पाव",
/// "१ लिटर", "4", "1 packet". It gives the same answers as the web app's lib/pricing/quantity.ts.
library;

enum PriceUnit { kg, litre, piece, sack }

class Quantity {
  const Quantity(this.unit, this.amount, this.packs);

  final PriceUnit unit;

  /// Total in that unit.
  final double amount;

  /// How many packs that total is made of ("2 x 500 gm" is 2).
  final double packs;
}

final _units = <String, (PriceUnit, double)>{
  for (final (unit, factor, names) in const [
    (PriceUnit.kg, 1.0, 'kg kgs kilo kilos kilogram kilograms किलो किग्रा केजी कि किग्रॅ कीलो'),
    (PriceUnit.kg, 1.0, 'কেজি কিলো કિલો કિગ્રા કેજી ਕਿਲੋ ਕਿੱਲੋ କିଲୋ କେଜି கிலோ கிகி కిలో కిలోలు కేజీ ಕಿಲೋ ಕೆಜಿ ಕಿಲೊ കിലോ കിലോഗ്രാം کلو کیلو کلوگرام кг'),
    (PriceUnit.kg, 0.001, 'g gm gms gr grm gram grams ग्रॅम ग्राम ग्रा'),
    (PriceUnit.kg, 0.001, 'গ্রাম ગ્રામ ਗ੍ਰਾਮ ଗ୍ରାମ கிராம் గ్రాములు గ్రాము గ్రాముల గ్రా ಗ್ರಾಂ ಗ್ರಾಮ್ ഗ്രാം گرام г'),
    (PriceUnit.kg, 0.933, 'सेर'),
    (PriceUnit.sack, 1.0, 'गोण गोणी गोणि gon goni sack sacks बोरी बोरा बोरे bori'),
    (PriceUnit.kg, 14.5, 'shep'),
    (PriceUnit.litre, 1.0, 'l lt ltr ltrs litre litres liter liters लिटर लीटर ली'),
    (PriceUnit.litre, 1.0, 'লিটার લિટર લીટર ਲੀਟਰ ਲਿਟਰ ଲିଟର லிட்டர் లీటర్ లీటరు లీటర్లు ಲೀಟರ್ ലിറ്റർ لیٹر لٹر л'),
    (PriceUnit.litre, 0.001, 'ml मिली एमएल মিলি મિલી ਮਿਲੀ ମିଲି மிலி మిలీ ಮಿಲಿ മില്ലി ملی мл'),
    (PriceUnit.piece, 12.0, 'dozen doz डझन डर्जन दर्जन ডজন ડઝન ਦਰਜਨ ଡଜନ டஜன் డజను డజన్ ಡಜನ್ ഡസൻ درجن'),
  ])
    for (final name in names.split(' ')) name: (unit, factor),
};

/// Fractions that mean kilos when written alone, as in "मैदा अर्धा".
final _fractions = <String, double>{
  for (final (value, names) in const [
    (0.25, 'पाव पावशेर quarter પા పావు ಕಾಲು കാൽ கால் ਪਾ پاؤ'),
    (0.5, 'अर्धा अर्धी अर्धे अर्ध आधा आधी half અડધો અડધું અડધા আধা হাফ ਅੱਧਾ ਅੱਧੀ ଅଧା அரை అర ಅರ್ಧ അര آدھا آدھی'),
    (0.75, 'पाऊण पौन'),
    (1.25, 'सव्वा सवा'),
    (1.5, 'दीड डेढ डेढ़ દોઢ দেড় ਡੇਢ ڈیڑھ'),
    (2.5, 'अडीच ढाई અઢી আড়াই ਢਾਈ ڈھائی'),
  ])
    for (final name in names.split(' ')) name: value,
};

/// Where the digits 0 to 9 start in scripts that have their own.
const _zeros = [0x966, 0x9E6, 0xA66, 0xAE6, 0xB66, 0xBE6, 0xC66, 0xCE6, 0xD66, 0x660, 0x6F0, 0x1C50, 0xABF0];

String toAsciiDigits(String text) {
  if (text.codeUnits.every((unit) => unit < 0x660)) return text;
  return String.fromCharCodes(text.runes.map((rune) {
    for (final zero in _zeros) {
      if (rune >= zero && rune < zero + 10) return 0x30 + rune - zero;
    }
    return rune;
  }));
}

double _number(String token) {
  final parts = token.split('/');
  final top = double.parse(parts.first);
  final bottom = parts.length > 1 ? double.parse(parts[1]) : 0;
  return bottom == 0 ? top : top / bottom;
}

final _thousands = RegExp(r'(\d),(?=\d{3})');
final _halves = RegExp(r'(\d*)\s*([½¼¾])');
final _sums = RegExp(r'(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)');
final _tokens = RegExp(r'\d+/\d+|\d*\.?\d+|[\p{L}\p{M}]+', unicode: true);
const _symbols = {'½': 0.5, '¼': 0.25, '¾': 0.75};

/// Null when the text holds no quantity at all.
Quantity? readQuantity(String? text) {
  if (text == null || text.isEmpty) return null;
  final clean = toAsciiDigits(text)
      .toLowerCase()
      .replaceAllMapped(_thousands, (m) => m[1]!)
      .replaceAllMapped(_halves, (m) => '${(double.tryParse(m[1]!) ?? 0) + _symbols[m[2]]!}')
      .replaceAllMapped(_sums, (m) => '${double.parse(m[1]!) + double.parse(m[2]!)}');

  PriceUnit? unit;
  var amount = 0.0;
  double? pending;
  var pendingIsFraction = false;
  var packs = 1.0;
  var found = false;

  void measure(PriceUnit next, double value) {
    amount = (unit == next ? amount : 0) + value;
    unit = next;
    pending = null;
    pendingIsFraction = false;
  }

  // A number nobody claimed with a unit is a pack count, unless it was "half".
  void flush() {
    if (pending == null) return;
    pendingIsFraction ? measure(PriceUnit.kg, pending!) : packs *= pending!;
    pending = null;
  }

  for (final match in _tokens.allMatches(clean)) {
    final token = match[0]!;
    final first = token.codeUnitAt(0);
    if (first == 0x2E || (first >= 0x30 && first <= 0x39)) {
      flush();
      pending = _number(token);
    } else if (_fractions[token] case final fraction?) {
      // "2 पाव" is two quarters.
      pending = (pending ?? 1) * fraction;
      pendingIsFraction = true;
    } else if (_units[token] case (final next, final factor)?) {
      measure(next, (pending ?? 1) * factor);
    } else {
      continue;
    }
    found = true;
  }
  flush();

  if (!found) return null;
  return unit == null ? Quantity(PriceUnit.piece, packs, packs) : Quantity(unit!, amount * packs, packs);
}

bool isQuantityWord(String word) => _units.containsKey(word) || _fractions.containsKey(word) || countWordOf(word) != null;

final _slip = RegExp(r'([\d०-९][\d०-९.]*)\s*([\p{L}\p{M}]+)', unicode: true);

/// Corrects a slip like "250 litre" to "250 ml". Nobody buys 100 litres or kilos of anything here, and it
/// would put a lakh of rupees on the list.
String tidyQuantity(String text) => text.replaceAllMapped(_slip, (m) {
      final unit = _units[m[2]!.toLowerCase()];
      final small = unit == null || unit.$2 != 1 ? null : const {PriceUnit.kg: 'gm', PriceUnit.litre: 'ml'}[unit.$1];
      final digits = toAsciiDigits(m[1]!);
      return small != null && (double.tryParse(digits) ?? 0) >= 100 ? '$digits $small' : m[0]!;
    });

final _packSize = RegExp(r'(\d+(?:\.\d+)?)\s*(kgs?|gms?|g|ltrs?|litres?|l|ml)(?![a-z])', caseSensitive: false);

/// Pulls a pack size out of a printed product name: "TOOR DAL 1KG" gives "1 kg".
String? packSizeFromName(String name) {
  final match = _packSize.firstMatch(toAsciiDigits(name));
  return match == null ? null : '${match[1]} ${match[2]!.toLowerCase()}';
}

// ---------------------------------------------------------------------------
// Words that count things, and stepping a quantity up or down
// ---------------------------------------------------------------------------

enum CountWord {
  piece('piece', 'pieces', 'pc pcs nos no नग पीस પીસ পিস பீஸ் ముక్క ಪೀಸ್ പീസ് ਪੀਸ عدد'),
  packet('packet', 'packets', 'pkt pkts pack packs पैकेट पॅकेट पाकीट पाकिट પેકેટ প্যাকেট ପ୍ୟାକେଟ ਪੈਕਟ பாக்கெட் ప్యాకెట్ ప్యాకెట్లు ಪ್ಯಾಕೆಟ್ പാക്കറ്റ് پیکٹ'),
  bottle('bottle', 'bottles', 'बोतल बाटली बॉटल બોટલ বোতল ବୋତଲ ਬੋਤਲ பாட்டில் సీసా ಬಾಟಲ್ ಬಾಟಲಿ കുപ്പി بوتل'),
  box('box', 'boxes', 'डिब्बा डबा डबी ડબ્બો ডিব্বা বাক্স ਡੱਬਾ பெட்டி డబ్బా ಡಬ್ಬ പെട്ടി ڈبہ'),
  bunch('bunch', 'bunches', 'जुडी गड्डी ઝૂડી আঁটি கட்டு కట్ట ಕಟ್ಟು കെട്ട് ਗੁੱਛੀ گڈی');

  const CountWord(this.one, this.many, this._others);

  final String one;
  final String many;
  final String _others;
}

final _countWords = <String, CountWord>{
  for (final word in CountWord.values)
    for (final name in [word.one, word.many, ...word._others.split(' ')]) name: word,
};

CountWord? countWordOf(String word) => _countWords[word];

/// "1.5", "2": a number the way people write it.
String plainNumber(num value) {
  final text = value.toStringAsFixed(2);
  return text.contains('.') ? text.replaceFirst(RegExp(r'\.?0+$'), '') : text;
}

/// The usual way this app writes an amount.
String writeQuantity(PriceUnit unit, num amount, {CountWord word = CountWord.piece}) => switch (unit) {
      PriceUnit.kg => amount < 0.9995 ? '${plainNumber(amount * 1000)} gm' : '${plainNumber(amount)} kg',
      PriceUnit.litre => amount < 0.9995 ? '${plainNumber(amount * 1000)} ml' : '${plainNumber(amount)} litre',
      PriceUnit.sack => '${plainNumber(amount)} गोण',
      PriceUnit.piece => '${plainNumber(amount)} ${amount == 1 ? word.one : word.many}',
    };

const _weightSteps = [0.05, 0.1, 0.2, 0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 40, 50];

/// The next amount up or down a shop sells: 250 gm, 500 gm, 750 gm, 1 kg and so on. Null below the smallest.
String? stepQuantity(String text, int direction) {
  final now = readQuantity(text) ?? const Quantity(PriceUnit.piece, 1, 1);
  final lower = toAsciiDigits(text).toLowerCase();
  // "2 x 500 gm" becomes "3 x 500 gm".
  if (RegExp(r'^\s*\d+\s*x\s*').firstMatch(lower) case final times?) {
    final packs = now.packs + direction;
    final size = text.substring(times.end).trim();
    return packs < 1 ? null : (packs == 1 ? size : '${plainNumber(packs)} x $size');
  }
  if (now.unit == PriceUnit.kg || now.unit == PriceUnit.litre) {
    final next = direction > 0
        ? _weightSteps.where((step) => step > now.amount + 0.001).firstOrNull ?? now.amount + 10
        : _weightSteps.where((step) => step < now.amount - 0.001).lastOrNull;
    return next == null ? null : writeQuantity(now.unit, next);
  }
  final words = _tokens.allMatches(lower).map((m) => m[0]!);
  final dozen = words.any((word) => _units[word]?.$2 == 12);
  final amount = (dozen ? now.amount / 12 : now.amount) + direction;
  if (amount <= 0) return null;
  if (dozen) return '${plainNumber(amount)} dozen';
  return writeQuantity(now.unit, amount, word: words.map(countWordOf).nonNulls.firstOrNull ?? CountWord.piece);
}

/// A unit in a person's language, for showing "2 packets" as "2 पैकेट". Saved quantities stay as they are,
/// because people in one family read different languages.
enum UnitWord { kg, g, litre, ml, dozen, sack, piece, packet, bottle, box, bunch }

final _simple = RegExp(r'^(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?|\d+/\d+)\s*([\p{L}\p{M}]+)?$', unicode: true);

String showQuantity(String? text, String Function(UnitWord unit, num amount) word) {
  if (text == null || text.isEmpty) return '';
  final match = _simple.firstMatch(toAsciiDigits(text).toLowerCase().trim());
  if (match == null) return text;
  final name = match[3];
  if (name == null) return text;
  final unit = switch (_units[name]) {
    (PriceUnit.kg, 1) => UnitWord.kg,
    (PriceUnit.kg, 0.001) => UnitWord.g,
    (PriceUnit.litre, 1) => UnitWord.litre,
    (PriceUnit.litre, 0.001) => UnitWord.ml,
    (PriceUnit.piece, _) => UnitWord.dozen,
    (PriceUnit.sack, _) => UnitWord.sack,
    _ => switch (countWordOf(name)) {
        CountWord.piece => UnitWord.piece,
        CountWord.packet => UnitWord.packet,
        CountWord.bottle => UnitWord.bottle,
        CountWord.box => UnitWord.box,
        CountWord.bunch => UnitWord.bunch,
        null => null,
      },
  };
  if (unit == null) return text;
  final times = match[1] == null ? '' : '${match[1]} × ';
  return '$times${match[2]} ${word(unit, _number(match[2]!))}';
}

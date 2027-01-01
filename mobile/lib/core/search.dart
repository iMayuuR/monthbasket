import 'quantity.dart';

/// Finds items the way people write them: in any Indian script, in Latin letters ("tandul", "chawal", "arisi"),
/// with short or long vowels, and with a slip of the finger.

/// What the letters of Indian scripts sound like. Their Unicode blocks all follow one order, so one table,
/// counted from the start of a block, reads Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu,
/// Kannada and Malayalam.
const _sounds = <int, String>{
  0x02: 'n', 0x03: 'h', //
  0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0A: 'u', 0x0B: 'ri', 0x0D: 'e', 0x0E: 'e', 0x0F: 'e',
  0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au', 0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'n',
  0x1A: 'ch', 0x1B: 'ch', 0x1C: 'j', 0x1D: 'j', 0x1E: 'n', 0x1F: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n',
  0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n', 0x2A: 'p', 0x2B: 'f', 0x2C: 'b', 0x2D: 'bh',
  0x2E: 'm', 0x2F: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l', 0x35: 'v', 0x36: 'sh', 0x37: 'sh',
  0x38: 's', 0x39: 'h', 0x3E: 'a', 0x3F: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ri', 0x45: 'e', 0x46: 'e',
  0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4A: 'o', 0x4B: 'o', 0x4C: 'au', 0x58: 'k', 0x59: 'kh', 0x5A: 'g', 0x5B: 'j',
  0x5C: 'd', 0x5D: 'dh', 0x5E: 'f', 0x5F: 'y', 0x70: 'n',
};

/// Letters outside that order.
const _others = <int, String>{
  0x9CE: 't', 0xB71: 'v', 0xD7A: 'n', 0xD7B: 'n', 0xD7C: 'r', 0xD7D: 'l', 0xD7E: 'l', 0xD7F: 'k', // ৎ ୱ and chillu letters
};

/// Urdu, Kashmiri, Sindhi, Arabic and Persian letters.
const _arabic = {
  'ا': 'a', 'آ': 'a', 'أ': 'a', 'إ': 'i', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't', 'ث': 's', 'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh',
  'د': 'd', 'ڈ': 'd', 'ذ': 'z', 'ر': 'r', 'ڑ': 'd', 'ز': 'z', 'ژ': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z', 'ط': 't', 'ظ': 'z',
  'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'k', 'ک': 'k', 'ك': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n', 'و': 'o', 'ہ': 'h',
  'ه': 'h', 'ھ': 'h', 'ء': '', 'ی': 'i', 'ي': 'i', 'ے': 'e', 'ئ': 'i', 'ؤ': 'o', 'ة': 'a',
};

const _tamil = 0xB80;

bool _isVowelSign(int offset) => offset >= 0x3E && offset <= 0x4D;

/// The word in Latin letters, roughly as it sounds.
String romanize(String text) {
  final out = StringBuffer();
  final runes = text.runes.toList();
  for (final (i, rune) in runes.indexed) {
    if (rune < 0x900 || rune >= 0xD80) {
      out.write(_arabic[String.fromCharCode(rune)] ?? String.fromCharCode(rune));
      continue;
    }
    final block = rune - rune % 0x80;
    final offset = rune - block;
    // Tamil writes s and ch with one letter.
    final sound = _others[rune] ?? (block == _tamil && offset == 0x1A ? 's' : _sounds[offset]);
    if (sound == null) continue;
    out.write(sound);
    final isConsonant = (offset >= 0x15 && offset <= 0x39) || (offset >= 0x58 && offset <= 0x5F);
    if (!isConsonant || i + 1 == runes.length) continue;
    final next = runes[i + 1];
    // A consonant carries an "a" unless a vowel sign follows. A dot below changes the consonant first.
    final after = next % 0x80 == 0x3C && i + 2 < runes.length ? runes[i + 2] : next;
    if (after >= 0x900 && after < 0xD80 && !_isVowelSign(after % 0x80)) out.write('a');
  }
  return out.toString();
}

final _accents = {
  for (final (plain, letters) in const [
    ('a', 'àáâãäåā'), ('c', 'çćč'), ('e', 'èéêëēėę'), ('i', 'ìíîïī'), ('n', 'ñńṇṅ'), ('o', 'òóôõöøō'), //
    ('s', 'śšṣ'), ('u', 'ùúûüū'), ('y', 'ýÿ'), ('z', 'źżž'), ('t', 'ṭ'), ('d', 'ḍ'), ('l', 'ł'),
  ])
    for (final letter in letters.split('')) letter: plain,
};
final _folds = [
  (RegExp('ph'), 'f'), (RegExp('[kcgtdbpjs]h'), ''), (RegExp('ck|q|c'), 'k'), (RegExp('x'), 'ks'), //
  (RegExp('w'), 'v'), (RegExp('z'), 'j'), (RegExp('ee|ii|ea'), 'i'), (RegExp('oo|uu|ou'), 'u'), (RegExp('ai|ay|ei|ey'), 'e'), //
  (RegExp('au|ow'), 'o'), (RegExp('y'), 'i'),
];
final _notLetter = RegExp(r'[^\p{L}\p{M}\d]+', unicode: true);
final _double = RegExp(r'(.)\1+');

/// Spellings that sound alike become equal: "chawal", "chaaval" and "चावल".
String soundOf(String word) {
  var text = romanize(word.toLowerCase());
  if (text.codeUnits.any((unit) => unit > 0x7F)) text = text.split('').map((letter) => _accents[letter] ?? letter).join();
  for (final (from, to) in _folds) {
    // An aspirated letter keeps its first half: kh is k.
    text = to.isEmpty ? text.replaceAllMapped(from, (m) => m[0]![0] == 'c' ? 'č' : m[0]![0]) : text.replaceAll(from, to);
  }
  text = text.replaceAll('č', 'ch').replaceAllMapped(_double, (m) => m[1]!);
  // Hindi and Marathi don't say a final "a".
  return text.length > 2 && text.endsWith('a') ? text.substring(0, text.length - 1) : text;
}

List<String> wordsOf(String text) => text.split(_notLetter).where((word) => word.isNotEmpty).toList();

/// How many letters differ, or more than [most] when it is not worth counting on.
int _distance(String a, String b, int most) {
  if ((a.length - b.length).abs() > most) return most + 1;
  var (before, row) = (List.filled(b.length + 1, 0), List.generate(b.length + 1, (i) => i));
  for (var i = 1; i <= a.length; i++) {
    final next = List.filled(b.length + 1, i);
    for (var j = 1; j <= b.length; j++) {
      final same = a.codeUnitAt(i - 1) == b.codeUnitAt(j - 1);
      var best = same ? row[j - 1] : 1 + [row[j - 1], row[j], next[j - 1]].reduce((x, y) => x < y ? x : y);
      // Two letters in the wrong order are one slip.
      if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] && before[j - 2] + 1 < best) best = before[j - 2] + 1;
      next[j] = best;
    }
    (before, row) = (row, next);
  }
  return row.last;
}

class SearchIndex<T> {
  SearchIndex(Iterable<(T, Iterable<String>)> entries)
      : _entries = [
          for (final (item, names) in entries)
            (item: item, names: {for (final name in names) wordsOf(name).map(soundOf).where((word) => word.isNotEmpty).join(' ')}..remove('')),
        ];

  final List<({T item, Set<String> names})> _entries;

  /// Best matches first, each with a score from 0 to 1. [boost] can lift what the family often buys.
  List<(T, double)> find(String query, {int limit = 30, double Function(T item)? boost}) {
    final words = wordsOf(query).map(soundOf).where((word) => word.isNotEmpty).toList();
    if (words.isEmpty) return [];
    final found = <(T, double)>[];
    for (final (:item, :names) in _entries) {
      var best = 0.0;
      for (final name in names) {
        final score = _score(words, name);
        if (score > best) best = score;
      }
      if (best > 0) found.add((item, best + (boost?.call(item) ?? 0)));
    }
    final order = {for (final (i, entry) in found.indexed) entry: i};
    found.sort((a, b) => b.$2 != a.$2 ? b.$2.compareTo(a.$2) : order[a]! - order[b]!);
    return found.take(limit).toList();
  }

  static double _score(List<String> query, String name) {
    final text = query.join(' ');
    if (name == text) return 1;
    if (name.startsWith(text)) return 0.9 - 0.1 * (1 - text.length / name.length);
    final parts = name.split(' ');
    var sum = 0.0;
    for (final word in query) {
      var best = 0.0;
      for (final part in parts) {
        final score = part == word
            ? 0.85
            : part.startsWith(word)
                ? 0.6 + 0.2 * word.length / part.length
                : word.length >= 4 && part.contains(word)
                    ? 0.5
                    : _slip(word, part);
        if (score > best) best = score;
      }
      if (best == 0) return 0;
      sum += best;
    }
    // "Oil" should find "Oil" before "Coconut oil hair pack".
    return sum / query.length - 0.02 * (parts.length - query.length).clamp(0, 5);
  }

  static double _slip(String word, String part) {
    final most = word.length >= 7 ? 2 : (word.length >= 4 ? 1 : 0);
    if (most == 0) return 0;
    final target = part.length > word.length + most ? part.substring(0, word.length) : part;
    final distance = _distance(word, target, most);
    return distance > most ? 0 : 0.45 - 0.1 * distance;
  }
}

// ---------------------------------------------------------------------------
// "2 kilo tandul, 1 litre tel, sabun 4": several items in one go, typed or spoken
// ---------------------------------------------------------------------------

/// Numbers as words, because that is how speech often arrives.
final _numberWords = <String, int>{
  for (final (value, names) in const [
    (1, 'one ek एक એક এক ਇੱਕ ਇਕ ଏକ ஒரு ஒன்று ఒక ఒకటి ಒಂದು ഒരു ഒന്ന് ایک'),
    (2, 'two do don दो दोन બે দুই ਦੋ ଦୁଇ இரண்டு ரெண்டு రెండు ಎರಡು രണ്ട് دو'),
    (3, 'three teen तीन ત્રણ তিন ਤਿੰਨ ତିନି மூன்று மூணு మూడు ಮೂರು മൂന്ന് تین'),
    (4, 'four char चार ચાર চার ਚਾਰ ଚାରି நான்கு நாலு నాలుగు ನಾಲ್ಕು നാല് چار'),
    (5, 'five paanch panch पांच पाँच पाच પાંચ পাঁচ ਪੰਜ ପାଞ୍ଚ ஐந்து அஞ்சு ఐదు ಐದು അഞ്ച് پانچ'),
    (6, 'six chhe छह छः सहा છ ছয় ਛੇ ଛଅ ஆறு ఆరు ಆರು ആറ് چھ'),
    (7, 'seven saat सात સાત সাত ਸੱਤ ସାତ ஏழு ఏడు ಏಳು ഏഴ് سات'),
    (8, 'eight aath आठ આઠ আট ਅੱਠ ଆଠ எட்டு ఎనిమిది ಎಂಟು എട്ട് آٹھ'),
    (9, 'nine nau नौ नऊ નવ নয় ਨੌਂ ନଅ ஒன்பது తొమ్మిది ಒಂಬತ್ತು ഒമ്പത് نو'),
    (10, 'ten das दस दहा દસ দশ ਦਸ ଦଶ பத்து పది ಹತ್ತು പത്ത് دس'),
    (12, 'twelve barah बारह बारा બાર বারো ਬਾਰਾਂ ବାର பன்னிரண்டு పన్నెండు ಹನ್ನೆರಡು പന്ത്രണ്ട് بارہ'),
    (50, 'fifty pachas पचास पन्नास પચાસ পঞ্চাশ ਪੰਜਾਹ ପଚାଶ ஐம்பது యాభై ಐವತ್ತು അമ്പത് پچاس'),
    (100, 'hundred सौ शंभर સો একশো ਸੌ ଶହେ நூறு వంద ನೂರು നൂറ് سو'),
    (200, 'दोनशे'), (250, 'अडीचशे'), (500, 'पाचशे'),
  ])
    for (final name in names.split(' ')) name: value,
};

const _and = {'and', 'aur', 'ani', 'और', 'आणि', 'અને', 'এবং', 'আর', 'ਅਤੇ', 'ਤੇ', 'ଏବଂ', 'மற்றும்', 'మరియు', 'ಮತ್ತು', 'പിന്നെ', 'اور'};
final _part = RegExp(r'[,;\n+•]|\s[-–]\s');
final _token = RegExp(r'\d+/\d+|\d*\.?\d+|[½¼¾]|[\p{L}\p{M}]+|\(|\)', unicode: true);

/// A name and an amount, as far as the text had them.
typedef SpokenItem = ({String name, String quantity});

List<SpokenItem> readItems(String text) => [
      for (final part in text.replaceAllMapped(RegExp(r'(\d),(?=\d{3}\b)'), (m) => m[1]!).split(_part)) ..._readPart(part),
    ];

Iterable<SpokenItem> _readPart(String part) sync* {
  final name = <String>[];
  final amount = <String>[];
  // People say "2 kilo rice 1 litre oil" or "rice 2 kilo oil 1 litre". The first word tells which.
  bool? amountFirst;

  SpokenItem? take() {
    final item = (name: name.join(' '), quantity: _amount(amount));
    name.clear();
    amount.clear();
    return item.name.isEmpty ? null : item;
  }

  for (final match in _token.allMatches(toAsciiDigits(part))) {
    final word = match[0]!;
    final lower = word.toLowerCase();
    if (_and.contains(lower)) {
      if (take() case final item?) yield item;
      amountFirst = null;
      continue;
    }
    final number = _numberWords[lower];
    final isAmount = number != null || isQuantityWord(lower) || RegExp(r'^[\d.½¼¾]').hasMatch(word);
    amountFirst ??= isAmount;
    final startsNext = isAmount ? amountFirst && name.isNotEmpty : !amountFirst && amount.isNotEmpty;
    if (startsNext) {
      if (take() case final item?) yield item;
    }
    isAmount ? amount.add(number?.toString() ?? word) : name.add(word);
  }
  if (take() case final item?) yield item;
}

/// Writes an amount the way the rest of the app does, so that "दो किलो" and "2 kilo" are one thing.
String _amount(List<String> words) {
  if (words.isEmpty) return '';
  final text = words.join(' ');
  final read = readQuantity(text);
  if (read == null) return '';
  final lower = words.map((word) => word.toLowerCase());
  final word = lower.map(countWordOf).nonNulls.firstOrNull;
  if (read.unit == PriceUnit.piece && word == null) {
    final dozens = read.amount / 12;
    if (lower.any((word) => readQuantity('1 $word')?.amount == 12)) return '${plainNumber(dozens)} dozen';
  }
  return tidyQuantity(writeQuantity(read.unit, read.amount, word: word ?? CountWord.piece));
}

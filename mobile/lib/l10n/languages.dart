import 'package:flutter/widgets.dart';
import 'package:cupertino_ui/cupertino_ui.dart' show CupertinoLocalizations, GlobalCupertinoLocalizations;
import 'package:flutter_localizations/flutter_localizations.dart' show GlobalWidgetsLocalizations;
import 'package:material_ui/material_ui.dart' show GlobalMaterialLocalizations, MaterialLocalizations;

import 'names.dart';
import 'strings.dart';

/// A language of the app: its name in itself and in English. [near] is a related language that fills in where Flutter,
/// or the list of item names, does not have this one.
typedef Language = ({String code, String name, String english, String? near, bool indian});

Language _indian(String code, String name, String english, [String? near]) => (code: code, name: name, english: english, near: near, indian: true);
Language _world(String code, String name, String english, [String? near]) => (code: code, name: name, english: english, near: near, indian: false);

/// English, then India's 22 scheduled languages, then the world's, each by number of speakers.
final languages = <Language>[
  _world('en', 'English', 'English'),
  _indian('hi', 'हिन्दी', 'Hindi'),
  _indian('bn', 'বাংলা', 'Bengali'),
  _indian('mr', 'मराठी', 'Marathi'),
  _indian('te', 'తెలుగు', 'Telugu'),
  _indian('ta', 'தமிழ்', 'Tamil'),
  _indian('gu', 'ગુજરાતી', 'Gujarati'),
  _indian('ur', 'اردو', 'Urdu'),
  _indian('kn', 'ಕನ್ನಡ', 'Kannada'),
  _indian('or', 'ଓଡ଼ିଆ', 'Odia'),
  _indian('ml', 'മലയാളം', 'Malayalam'),
  _indian('pa', 'ਪੰਜਾਬੀ', 'Punjabi'),
  _indian('as', 'অসমীয়া', 'Assamese'),
  _indian('mai', 'मैथिली', 'Maithili', 'hi'),
  _indian('sat', 'ᱥᱟᱱᱛᱟᱲᱤ', 'Santali', 'en'),
  _indian('ks', 'کٲشُر', 'Kashmiri', 'ur'),
  _indian('ne', 'नेपाली', 'Nepali'),
  _indian('sd', 'سنڌي', 'Sindhi', 'ur'),
  _indian('doi', 'डोगरी', 'Dogri', 'hi'),
  _indian('kok', 'कोंकणी', 'Konkani', 'mr'),
  _indian('mni', 'ꯃꯤꯇꯩꯂꯣꯟ', 'Manipuri', 'en'),
  _indian('brx', 'बड़ो', 'Bodo', 'hi'),
  _indian('sa', 'संस्कृतम्', 'Sanskrit', 'hi'),
  _world('zh', '简体中文', 'Chinese (Simplified)'),
  _world('zh_Hant', '繁體中文', 'Chinese (Traditional)'),
  _world('es', 'Español', 'Spanish'),
  _world('ar', 'العربية', 'Arabic'),
  _world('fr', 'Français', 'French'),
  _world('pt', 'Português', 'Portuguese'),
  _world('ru', 'Русский', 'Russian'),
  _world('id', 'Bahasa Indonesia', 'Indonesian'),
  _world('de', 'Deutsch', 'German'),
  _world('ja', '日本語', 'Japanese'),
  _world('sw', 'Kiswahili', 'Swahili'),
  _world('vi', 'Tiếng Việt', 'Vietnamese'),
  _world('tr', 'Türkçe', 'Turkish'),
  _world('fil', 'Filipino', 'Filipino'),
  _world('ko', '한국어', 'Korean'),
  _world('fa', 'فارسی', 'Persian'),
  _world('it', 'Italiano', 'Italian'),
  _world('th', 'ไทย', 'Thai'),
  _world('am', 'አማርኛ', 'Amharic'),
  _world('ms', 'Bahasa Melayu', 'Malay'),
  _world('my', 'မြန်မာ', 'Burmese'),
  _world('pl', 'Polski', 'Polish'),
  _world('uk', 'Українська', 'Ukrainian'),
  _world('nl', 'Nederlands', 'Dutch'),
  _world('ro', 'Română', 'Romanian'),
  _world('si', 'සිංහල', 'Sinhala'),
  _world('km', 'ខ្មែរ', 'Khmer'),
  _world('el', 'Ελληνικά', 'Greek'),
  _world('hu', 'Magyar', 'Hungarian'),
  _world('cs', 'Čeština', 'Czech'),
  _world('sv', 'Svenska', 'Swedish'),
  _world('he', 'עברית', 'Hebrew'),
  _world('sr', 'Српски', 'Serbian'),
  _world('bg', 'Български', 'Bulgarian'),
  _world('hr', 'Hrvatski', 'Croatian'),
  _world('da', 'Dansk', 'Danish'),
  _world('fi', 'Suomi', 'Finnish'),
  _world('sk', 'Slovenčina', 'Slovak'),
  _world('nb', 'Norsk bokmål', 'Norwegian'),
];

Language languageOf(String code) => languages.firstWhere((language) => language.code == code, orElse: () => languages.first);

/// Months in the languages that the intl package does not know and that say them in their own way.
const monthNames = <String, List<String>>{
  'brx': ['जानुवारी', 'फेब्रुवारी', 'मार्स', 'एप्रिल', 'मे', 'जुन', 'जुलाइ', 'आगस्थ', 'सेबथेज्ब़र', 'अखथबर', 'नबेज्ब़र', 'दिसेज्ब़र'],
  'kok': ['जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रील', 'मे', 'जून', 'जुलय', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'],
  'mai': ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितम्बर', 'अक्टूबर', 'नवम्बर', 'दिसम्बर'],
  'mni': ['ꯖꯅꯨꯋꯥꯔꯤ', 'ꯐꯦꯕ꯭ꯔꯨꯋꯥꯔꯤ', 'ꯃꯥꯔꯆ', 'ꯑꯦꯞꯔꯤꯜ', 'ꯃꯦ', 'ꯖꯨꯟ', 'ꯖꯨꯂꯥꯏ', 'ꯑꯣꯒꯁ꯭ꯠ', 'ꯁꯦꯞꯇꯦꯝꯕꯔ', 'ꯑꯣꯛꯇꯣꯕꯔ', 'ꯅꯚꯦꯝꯕꯔ', 'ꯗꯤꯁꯦꯝꯕꯔ'],
  'sa': ['जनवरीमासः', 'फरवरीमासः', 'मार्चमासः', 'अप्रैलमासः', 'मईमासः', 'जूनमासः', 'जुलाईमासः', 'अगस्तमासः', 'सितम्बरमासः', 'अक्टूबरमासः', 'नवम्बरमासः', 'दिसम्बरमासः'],
  'sat': ['ᱡᱟᱱᱣᱟᱨᱤ', 'ᱯᱷᱮᱵᱽᱨᱩᱣᱟᱨᱤ', 'ᱢᱟᱨᱪ', 'ᱟᱯᱨᱮᱞ', 'ᱢᱮ', 'ᱡᱩᱱ', 'ᱡᱩᱞᱟᱭ', 'ᱟᱜᱟᱥᱛ', 'ᱥᱮᱯᱴᱮᱢᱵᱟᱨ', 'ᱚᱠᱴᱚᱵᱟᱨ', 'ᱱᱟᱣᱟᱢᱵᱟᱨ', 'ᱫᱤᱥᱟᱢᱵᱟᱨ'],
  'sd': ['جنوري', 'فيبروري', 'مارچ', 'اپريل', 'مئي', 'جون', 'جولاءِ', 'آگسٽ', 'سيپٽمبر', 'آڪٽوبر', 'نومبر', 'ڊسمبر'],
};

/// "zh_Hant" is Chinese in the traditional script.
Locale localeOf(String code) {
  final parts = code.split('_');
  return Locale.fromSubtags(languageCode: parts.first, scriptCode: parts.length > 1 ? parts[1] : null);
}

String codeOf(Locale locale) => locale.scriptCode == null ? locale.languageCode : '${locale.languageCode}_${locale.scriptCode}';

/// The language to take Flutter's own words, dates and plurals from.
String nearest(String code) => languageOf(code).near ?? code;

final localizationsDelegates = <LocalizationsDelegate<Object>>[
  S.delegate,
  const ItemNamesDelegate(),
  const _Nearest<MaterialLocalizations>(GlobalMaterialLocalizations.delegate),
  const _Nearest<CupertinoLocalizations>(GlobalCupertinoLocalizations.delegate),
  const _Nearest<WidgetsLocalizations>(GlobalWidgetsLocalizations.delegate),
];

/// Flutter does not know all of India's languages, so those borrow the words of its own buttons from a neighbour.
class _Nearest<T> extends LocalizationsDelegate<T> {
  const _Nearest(this.inner);

  final LocalizationsDelegate<T> inner;

  @override
  bool isSupported(Locale locale) => true;

  @override
  Future<T> load(Locale locale) => inner.load(inner.isSupported(locale) ? locale : localeOf(nearest(codeOf(locale))));

  @override
  bool shouldReload(_Nearest<T> old) => false;
}

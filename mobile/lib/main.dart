import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart' show Intl, NumberFormat;
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'config.dart';
import 'data/app.dart';
import 'data/backend.dart';
import 'data/store.dart';
import 'ui/about.dart';
import 'ui/app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  addLicences();
  phoneCurrency = _currencyHere();
  final store = Store.open(await getApplicationSupportDirectory());
  final server = serverUrl.isEmpty ? null : Supabase.initialize(url: serverUrl, publishableKey: serverKey, debug: kDebugMode);
  final backend = await server == null ? null : Backend(Supabase.instance.client);
  runApp(ProviderScope(
    overrides: [storeProvider.overrideWithValue(await store), backendProvider.overrideWithValue(backend)],
    child: const MonthBasket(),
  ));
}

/// The phone's country says which money people use. Most users are in India, so a phone without one counts as there.
String _currencyHere() {
  final parts = Platform.localeName.split('.').first.split(RegExp('[_-]'));
  if (parts.length < 2) return 'INR';
  final locale = Intl.verifiedLocale('${parts.first}_${parts.last}', NumberFormat.localeExists, onFailure: (_) => null);
  return locale == null ? 'INR' : NumberFormat.simpleCurrency(locale: locale).currencyName ?? 'INR';
}

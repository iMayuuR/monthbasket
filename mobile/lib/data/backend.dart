import 'dart:async';
import 'dart:io';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'models.dart';

/// Email and password of an account made from only a name. The phone keeps it, and signs in again with it.
typedef Login = ({String email, String password});

/// Everything this app asks of the server.
class Backend {
  Backend(this._client);

  final SupabaseClient _client;
  RealtimeChannel? _channel;

  String? get me => _client.auth.currentUser?.id;
  bool get hasEmail => me != null && !(_client.auth.currentUser?.email ?? '').endsWith('.invalid');
  String get email => _client.auth.currentUser?.email ?? '';

  /// Signed in by a link that opened the app, such as after Google.
  Stream<void> get signedIn => _client.auth.onAuthStateChange.where((change) => change.event == AuthChangeEvent.signedIn);

  /// The server's answers hold an error code for what people can do something about.
  Future<T> _try<T>(Future<T> Function() work) async {
    try {
      return await work().timeout(const Duration(seconds: 100));
    } on AppError {
      rethrow;
    } on FunctionException catch (error) {
      final details = error.details;
      throw AppError(details is Map && details['error'] is String ? details['error'] as String : 'server');
    } on AuthRetryableFetchException {
      throw const AppError('offline');
    } on AuthException catch (error) {
      throw AppError(error.code == 'otp_expired' || error.code == 'invalid_credentials' ? 'wrong_code' : error.code ?? 'server');
    } on PostgrestException catch (error) {
      throw AppError(error.code == 'PGRST301' || error.code == '401' ? 'signed_out' : 'server');
    } on TimeoutException {
      throw const AppError('offline');
    } on SocketException {
      throw const AppError('offline');
    } on Exception catch (error) {
      // The HTTP client has its own exception for a lost connection.
      throw AppError('$error'.contains('ClientException') ? 'offline' : 'server');
    }
  }

  static Json _checked(Object? answer) {
    final json = (answer as Map?)?.cast<String, Object?>() ?? {};
    if (json['error'] case final String code) throw AppError(code);
    return json;
  }

  /// A route of the server's "app" function.
  Future<Json> call(String route, Json body) => _try(() async => _checked((await _client.functions.invoke('app/$route', body: body)).data));

  Future<Object?> rpc(String name, [Json params = const {}]) => _try(() => _client.rpc<Object?>(name, params: params));

  Future<Login> makeAccount(String route, Json body) async {
    final answer = await call(route, body);
    return (email: answer['email'] as String, password: answer['password'] as String);
  }

  Future<void> signIn(Login login) => _try(() => _client.auth.signInWithPassword(email: login.email, password: login.password));
  Future<void> signOut() => _try(() => _client.auth.signOut(scope: SignOutScope.local)).catchError((Object _) {});

  Future<Json> startFamily(Json body) async => _checked(await rpc('start_family', body));
  Future<Json> enterFamily(Json body) async => _checked(await rpc('enter_family', body));
  Future<Json> sync({required Json known, required Json changes, required String device}) async =>
      _checked(await rpc('app_sync', {'known': known, 'changes': changes, 'device': device}));

  Future<void> update(String table, String column, String value, Json fields) => _try(() => _client.from(table).update(fields).eq(column, value));
  Future<void> delete(String table, Map<String, Object> match) => _try(() => _client.from(table).delete().match(match));

  /// Settings that reach every phone without a new version of the app.
  Future<Json> config() => _try(() async => {
        for (final row in await _client.from('app_config').select('key, value')) row['key'] as String: row['value'],
      });

  /// The ways to sign in that are turned on in Supabase.
  Future<bool> hasGoogle(String url, String key) => _try(() async {
        final request = await HttpClient().getUrl(Uri.parse('$url/auth/v1/settings'));
        request.headers.set('apikey', key);
        final text = await (await request.close()).transform(const SystemEncoding().decoder).join();
        return RegExp(r'"google":\s*true').hasMatch(text);
      }).catchError((Object _) => false);

  Future<void> emailCode(String email) => _try(() => _client.auth.signInWithOtp(email: email));
  Future<void> useEmailCode(String email, String code) => _try(() => _client.auth.verifyOTP(email: email, token: code, type: OtpType.email));
  Future<void> google(String returnTo) => _try(() => _client.auth.signInWithOAuth(OAuthProvider.google, redirectTo: returnTo));

  /// Hears from the family's other phones: that something changed, and who is in the shop right now.
  void listen(String family, {required String device, required void Function() onChange, required void Function(Set<String> people) onShopping}) {
    stopListening();
    final channel = _client.channel('family:$family', opts: RealtimeChannelConfig(private: true, key: me ?? device));
    channel
        .onBroadcast(
          event: 'changed',
          callback: (message) {
            final payload = message['payload'];
            if ((payload is Map ? payload : message)['device'] != device) onChange();
          },
        )
        .onPresenceSync((_) => onShopping({
              for (final person in channel.presenceState())
                if (person.presences.any((presence) => presence.payload['shopping'] != null)) person.key,
            }))
        .subscribe((status, _) {
      // Anything may have changed while this phone could not hear it.
      if (status == RealtimeSubscribeStatus.subscribed) onChange();
    });
    _channel = channel;
  }

  Future<void> showShopping(String? month) async {
    try {
      month == null ? await _channel?.untrack() : await _channel?.track({'shopping': month});
    } on Object {
      // Only a nicety for the others.
    }
  }

  void stopListening() {
    if (_channel case final channel?) unawaited(_client.removeChannel(channel).then((_) {}, onError: (_) {}));
    _channel = null;
  }
}

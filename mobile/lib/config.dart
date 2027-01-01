/// Where the app finds its server. A build gets these with --dart-define-from-file=server.json.
const serverUrl = String.fromEnvironment('SERVER_URL');

/// The public key, which every copy of the app holds. The database itself decides who may see what.
const serverKey = String.fromEnvironment('SERVER_KEY');

const webAddress = 'https://monthbasket.vercel.app';

/// Opens the app from a link, such as after signing in with Google.
const appScheme = 'com.monthbasket.app';

String inviteLink(String code) => '$webAddress/join/$code';

/// The family code of an invite link, or null.
String? codeInLink(Uri link) {
  final path = [if (link.scheme == appScheme) link.host, ...link.pathSegments];
  return path.length == 2 && path.first == 'join' ? path.last.toUpperCase() : null;
}

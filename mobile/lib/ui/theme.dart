import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../l10n/strings.dart';

/// The app's colours. Dark is true black with orange, light is white with green, as in the web app.
class Tokens extends ThemeExtension<Tokens> {
  const Tokens({
    required this.bg,
    required this.surface,
    required this.raised,
    required this.line,
    required this.ink,
    required this.muted,
    required this.accent,
    required this.accentInk,
    required this.accentSoft,
    required this.danger,
    required this.dangerSoft,
    required this.estimate,
  });

  final Color bg, surface, raised, line, ink, muted, accent, accentInk, accentSoft, danger, dangerSoft;

  /// For amounts that are expected, next to paid ones in the accent.
  final Color estimate;

  static const dark = Tokens(
    bg: Color(0xFF000000),
    surface: Color(0xFF131211),
    raised: Color(0xFF252321),
    line: Color(0xFF302D2A),
    ink: Color(0xFFF7F5F2),
    muted: Color(0xFFA8A29B),
    accent: Color(0xFFF77E2D),
    accentInk: Color(0xFF200C00),
    accentSoft: Color(0xFF361907),
    danger: Color(0xFFFF697D),
    dangerSoft: Color(0xFF3C0C18),
    estimate: Color(0xFF9085E9),
  );
  static const light = Tokens(
    bg: Color(0xFFFFFFFF),
    surface: Color(0xFFF4F6F2),
    raised: Color(0xFFE8ECE5),
    line: Color(0xFFDAE0D6),
    ink: Color(0xFF11170F),
    muted: Color(0xFF566152),
    accent: Color(0xFF0E743A),
    accentInk: Color(0xFFFFFFFF),
    accentSoft: Color(0xFFDCF3E3),
    danger: Color(0xFFBE2620),
    dangerSoft: Color(0xFFFDE8E6),
    estimate: Color(0xFF7C5CD6),
  );

  /// The accent as bars in a chart, where bright orange would drown out the other series.
  Color get paidBar => accent == dark.accent ? const Color(0xFFE9711F) : accent;

  /// The Shopper's screens are purple, so nobody wonders whose screen is open.
  Tokens get shopper => this == dark
      ? copyWith(accent: const Color(0xFFA093FF), accentInk: const Color(0xFF140B33), accentSoft: const Color(0xFF211B42), estimate: const Color(0xFFF77E2D))
      : copyWith(accent: const Color(0xFF6A48CC), accentInk: const Color(0xFFFFFFFF), accentSoft: const Color(0xFFECE7FB), estimate: const Color(0xFF0E743A));

  @override
  Tokens copyWith({Color? accent, Color? accentInk, Color? accentSoft, Color? estimate}) => Tokens(
        bg: bg, surface: surface, raised: raised, line: line, ink: ink, muted: muted, danger: danger, dangerSoft: dangerSoft, //
        accent: accent ?? this.accent, accentInk: accentInk ?? this.accentInk, accentSoft: accentSoft ?? this.accentSoft, estimate: estimate ?? this.estimate,
      );

  @override
  Tokens lerp(Tokens? other, double t) {
    if (other == null) return this;
    Color mix(Color a, Color b) => Color.lerp(a, b, t)!;
    return Tokens(
      bg: mix(bg, other.bg), surface: mix(surface, other.surface), raised: mix(raised, other.raised), line: mix(line, other.line), //
      ink: mix(ink, other.ink), muted: mix(muted, other.muted), accent: mix(accent, other.accent), accentInk: mix(accentInk, other.accentInk), //
      accentSoft: mix(accentSoft, other.accentSoft), danger: mix(danger, other.danger), dangerSoft: mix(dangerSoft, other.dangerSoft), //
      estimate: mix(estimate, other.estimate),
    );
  }
}

/// One family of letters for all Indian scripts and Latin. Other scripts use the phone's own.
const _font = 'AnekLatin';
const _fallback = [
  'AnekLatinExt', 'AnekVietnamese', 'AnekDevanagari', 'AnekGujarati', 'AnekBangla', 'AnekGurmukhi', 'AnekTamil', //
  'AnekTelugu', 'AnekKannada', 'AnekMalayalam', 'AnekOdia',
];

TextStyle _style(double size, double height, FontWeight weight, [double spacing = 0]) => TextStyle(
      fontFamily: _font,
      fontFamilyFallback: _fallback,
      fontSize: size,
      height: height / size,
      fontWeight: weight,
      letterSpacing: spacing,
      fontFeatures: const [FontFeature.tabularFigures()],
      leadingDistribution: TextLeadingDistribution.even,
    );

/// The sizes of text. Their colour comes from the surface they are on.
abstract final class Type {
  static final display = _style(40, 44, FontWeight.w800, -0.8);
  static final title = _style(28, 34, FontWeight.w800, -0.4);
  static final heading = _style(20, 26, FontWeight.w700, -0.1);
  static final name = _style(17, 22, FontWeight.w600);
  static final body = _style(16, 22, FontWeight.w500);
  static final label = _style(14, 18, FontWeight.w600);
  static final small = _style(13, 18, FontWeight.w500);
  static final tiny = _style(11.5, 14, FontWeight.w700);
}

abstract final class Motion {
  static const quick = Duration(milliseconds: 160);
  static const normal = Duration(milliseconds: 280);
  static const slow = Duration(milliseconds: 520);
  static const ease = Curves.easeOutCubic;
  static const pop = Curves.easeOutBack;
}

ThemeData buildTheme(Brightness brightness, {bool shopper = false}) {
  final base = brightness == Brightness.dark ? Tokens.dark : Tokens.light;
  final c = shopper ? base.shopper : base;
  final scheme = ColorScheme.fromSeed(seedColor: c.accent, brightness: brightness).copyWith(
    primary: c.accent, onPrimary: c.accentInk, primaryContainer: c.accentSoft, onPrimaryContainer: c.ink, //
    secondary: c.accent, onSecondary: c.accentInk, surface: c.bg, onSurface: c.ink, onSurfaceVariant: c.muted, //
    surfaceContainerLowest: c.bg, surfaceContainerLow: c.surface, surfaceContainer: c.surface, surfaceContainerHigh: c.raised, //
    surfaceContainerHighest: c.raised, outline: c.line, outlineVariant: c.line, error: c.danger, onError: c.bg, surfaceTint: Colors.transparent,
  );
  final field = OutlineInputBorder(borderRadius: BorderRadius.circular(18), borderSide: BorderSide.none);
  final text = TextTheme(
    displayLarge: Type.display, displayMedium: Type.display, displaySmall: Type.title, headlineLarge: Type.title, headlineMedium: Type.title, //
    headlineSmall: Type.heading, titleLarge: Type.heading, titleMedium: Type.name, titleSmall: Type.label, bodyLarge: Type.body, //
    bodyMedium: Type.body, bodySmall: Type.small, labelLarge: Type.label, labelMedium: Type.small, labelSmall: Type.tiny,
  ).apply(bodyColor: c.ink, displayColor: c.ink);
  return ThemeData(
    colorScheme: scheme,
    scaffoldBackgroundColor: c.bg,
    canvasColor: c.bg,
    fontFamily: _font,
    fontFamilyFallback: _fallback,
    textTheme: text,
    extensions: [c],
    splashFactory: InkSparkle.splashFactory,
    dividerTheme: DividerThemeData(color: c.line, thickness: 1, space: 1),
    appBarTheme: AppBarTheme(
      backgroundColor: c.bg,
      foregroundColor: c.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      titleTextStyle: Type.heading.copyWith(color: c.ink),
      systemOverlayStyle: systemBars(brightness),
    ),
    textSelectionTheme: TextSelectionThemeData(cursorColor: c.accent, selectionColor: c.accent.withValues(alpha: 0.3), selectionHandleColor: c.accent),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: c.surface,
      hintStyle: Type.body.copyWith(color: c.muted),
      labelStyle: Type.body.copyWith(color: c.muted),
      floatingLabelStyle: Type.label.copyWith(color: c.accent),
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 17),
      border: field,
      enabledBorder: field,
      focusedBorder: field.copyWith(borderSide: BorderSide(color: c.accent, width: 2)),
      errorBorder: field.copyWith(borderSide: BorderSide(color: c.danger, width: 2)),
      focusedErrorBorder: field.copyWith(borderSide: BorderSide(color: c.danger, width: 2)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: c.bg,
      modalBarrierColor: Colors.black.withValues(alpha: brightness == Brightness.dark ? 0.7 : 0.45),
      shape: RoundedRectangleBorder(
        borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
        side: brightness == Brightness.dark ? BorderSide(color: c.line) : BorderSide.none,
      ),
      dragHandleColor: c.line,
      showDragHandle: true,
      clipBehavior: Clip.antiAlias,
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: c.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      titleTextStyle: Type.heading.copyWith(color: c.ink),
      contentTextStyle: Type.body.copyWith(color: c.muted),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: c.ink,
      contentTextStyle: Type.label.copyWith(color: c.bg),
      // The accent of the other theme has enough contrast on the turned-around toast.
      actionTextColor: brightness == Brightness.dark ? Tokens.light.accent : Tokens.dark.accent,
      elevation: 0,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      insetPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(color: c.accent, linearTrackColor: c.raised, circularTrackColor: Colors.transparent),
    checkboxTheme: CheckboxThemeData(
      fillColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? c.accent : Colors.transparent),
      checkColor: WidgetStatePropertyAll(c.accentInk),
      side: BorderSide(color: c.muted, width: 2),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(7)),
    ),
    popupMenuTheme: PopupMenuThemeData(
      color: c.raised,
      elevation: 8,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      textStyle: Type.body.copyWith(color: c.ink),
    ),
    tooltipTheme: TooltipThemeData(
      decoration: BoxDecoration(color: c.ink, borderRadius: BorderRadius.circular(10)),
      textStyle: Type.small.copyWith(color: c.bg),
    ),
  );
}

SystemUiOverlayStyle systemBars(Brightness brightness) =>
    (brightness == Brightness.dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark).copyWith(
      statusBarColor: Colors.transparent,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarContrastEnforced: false,
    );

extension Look on BuildContext {
  Tokens get c => Theme.of(this).extension<Tokens>()!;
  S get s => S.of(this);
  bool get isDark => Theme.of(this).brightness == Brightness.dark;

  /// People who turn animations off in their phone's settings get none here either.
  bool get still => MediaQuery.disableAnimationsOf(this);
}

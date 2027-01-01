import 'dart:math';

import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import 'theme.dart';
import 'widgets.dart';

/// Text does not get wider than this on a tablet.
const readingWidth = 620.0;

/// Equal room at both sides, so that wide screens keep a column of [readingWidth].
double sideRoom(BuildContext context, [double least = 16]) => max(least, (MediaQuery.sizeOf(context).width - readingWidth) / 2);

/// A page that opens on top of the main ones.
class SubPage extends StatelessWidget {
  const SubPage({super.key, required this.title, required this.children, this.text, this.bottom, this.actions = const []});

  final String title;
  final String? text;
  final List<Widget> children;

  /// Stays at the bottom, above the keyboard.
  final Widget? bottom;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final side = sideRoom(context, 20);
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(max(10, side - 10), 8, max(10, side - 10), 4),
              child: Row(children: [const BackCircle(), const Spacer(), ...actions]),
            ),
            Expanded(
              child: ListView(
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                padding: EdgeInsets.fromLTRB(side, 8, side, 28 + (bottom == null ? MediaQuery.viewPaddingOf(context).bottom : 0)),
                children: [
                  Semantics(header: true, child: Text(title, style: Type.title)),
                  if (text case final text?) Padding(padding: const EdgeInsets.only(top: 6), child: Text(text, style: Type.body.copyWith(color: context.c.muted))),
                  const SizedBox(height: 22),
                  ...children,
                ],
              ),
            ),
            if (bottom case final bottom?)
              Padding(
                padding: EdgeInsets.fromLTRB(side, 10, side, 14 + (MediaQuery.viewInsetsOf(context).bottom > 0 ? 0 : MediaQuery.viewPaddingOf(context).bottom)),
                child: bottom,
              ),
          ],
        ),
      ),
    );
  }
}

class BackCircle extends StatelessWidget {
  const BackCircle({super.key, this.close = false});

  final bool close;

  @override
  Widget build(BuildContext context) => RoundButton(
        close ? LucideIcons.x : (Directionality.of(context) == TextDirection.rtl ? LucideIcons.arrowRight : LucideIcons.arrowLeft),
        label: MaterialLocalizations.of(context).backButtonTooltip,
        onTap: () => Navigator.maybePop(context),
      );
}

/// A text field with its name above it.
class Field extends StatelessWidget {
  const Field({
    super.key,
    required this.label,
    required this.controller,
    this.hint,
    this.error,
    this.help,
    this.style,
    this.keyboard,
    this.capitals = TextCapitalization.sentences,
    this.formatters,
    this.onChanged,
    this.onSubmitted,
    this.autofocus = false,
    this.action,
    this.maxLines = 1,
    this.align = TextAlign.start,
    this.suffix,
    this.prefix,
    this.fillColor,
    this.autofill,
    this.correct = true,
  });

  final String label;
  final TextEditingController controller;
  final String? hint;
  final String? error;
  final String? help;
  final TextStyle? style;
  final TextInputType? keyboard;
  final TextCapitalization capitals;
  final List<TextInputFormatter>? formatters;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final bool autofocus;
  final TextInputAction? action;
  final int maxLines;
  final TextAlign align;
  final Widget? suffix;

  /// Stands before what is typed, such as a currency sign.
  final String? prefix;
  final Color? fillColor;
  final Iterable<String>? autofill;

  /// Off for codes and keys, which a keyboard would only spoil.
  final bool correct;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 0, 4, 8),
              child: ExcludeSemantics(child: Text(label, style: Type.label.copyWith(color: context.c.muted))),
            ),
            Semantics(
              label: label,
              child: TextField(
                controller: controller,
                style: style ?? Type.name,
                keyboardType: keyboard,
                textCapitalization: capitals,
                inputFormatters: formatters,
                onChanged: onChanged,
                onSubmitted: onSubmitted,
                autofocus: autofocus,
                textInputAction: action,
                maxLines: maxLines,
                minLines: 1,
                textAlign: align,
                autofillHints: autofill,
                autocorrect: correct,
                enableSuggestions: correct,
                decoration: InputDecoration(
                  hintText: hint,
                  errorText: error,
                  errorMaxLines: 3,
                  suffixIcon: suffix,
                  prefixText: prefix == null ? null : '$prefix\u00A0',
                  prefixStyle: (style ?? Type.name).copyWith(color: context.c.muted, letterSpacing: 0),
                  hintStyle: (style ?? Type.body).copyWith(color: context.c.muted.withValues(alpha: 0.7)),
                  floatingLabelBehavior: FloatingLabelBehavior.always,
                  fillColor: fillColor,
                ),
              ),
            ),
            if (help case final help? when error == null)
              Padding(padding: const EdgeInsets.fromLTRB(6, 8, 6, 0), child: Text(help, style: Type.small.copyWith(color: context.c.muted))),
          ],
        ),
      );
}

/// A line about something that went wrong, next to what caused it.
class Problem extends StatelessWidget {
  const Problem(this.text, {super.key, this.action, this.onAction});

  final String text;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Semantics(
      liveRegion: true,
      child: Panel(
        color: c.dangerSoft,
        radius: 18,
        padding: const EdgeInsets.fromLTRB(16, 13, 16, 13),
        child: Row(
          children: [
            Icon(LucideIcons.circleAlert, size: 20, color: c.danger),
            const SizedBox(width: 12),
            Expanded(child: Text(text, style: Type.label.copyWith(color: c.ink, height: 1.35))),
            if (action case final action?)
              Press(onTap: onAction, child: Padding(padding: const EdgeInsetsDirectional.only(start: 12, top: 6, bottom: 6), child: Text(action, style: Type.label.copyWith(color: c.danger)))),
          ],
        ),
      ),
    );
  }
}

/// A dot that beats slowly while someone is in the shop.
class LiveDot extends StatefulWidget {
  const LiveDot({super.key, required this.color, this.size = 9});

  final Color color;
  final double size;

  @override
  State<LiveDot> createState() => _LiveDotState();
}

class _LiveDotState extends State<LiveDot> with SingleTickerProviderStateMixin {
  late final _beat = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    context.still ? _beat.stop() : _beat.repeat();
  }

  @override
  void dispose() {
    _beat.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: widget.size * 2,
        child: AnimatedBuilder(
          animation: _beat,
          builder: (context, child) => Stack(
            alignment: Alignment.center,
            children: [
              Opacity(
                opacity: 0.5 * (1 - _beat.value),
                child: Transform.scale(scale: 0.5 + _beat.value * 0.5, child: DecoratedBox(decoration: BoxDecoration(color: widget.color, shape: BoxShape.circle), child: const SizedBox.expand())),
              ),
              child!,
            ],
          ),
          child: Container(width: widget.size, height: widget.size, decoration: BoxDecoration(color: widget.color, shape: BoxShape.circle)),
        ),
      );
}

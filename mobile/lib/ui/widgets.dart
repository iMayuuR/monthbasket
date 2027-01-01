import 'dart:math';

import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:vector_graphics/vector_graphics_compat.dart';

import 'theme.dart';

/// Something to tap. It gives way a little under the finger.
class Press extends StatefulWidget {
  const Press({super.key, required this.onTap, required this.child, this.onLongPress, this.label, this.depth = 0.97, this.selected});

  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final Widget child;

  /// What a screen reader says, where the child has no text of its own.
  final String? label;
  final double depth;
  final bool? selected;

  @override
  State<Press> createState() => _PressState();
}

class _PressState extends State<Press> {
  bool _down = false;

  void _set(bool down) {
    if (_down != down && mounted) setState(() => _down = down);
  }

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        enabled: widget.onTap != null,
        selected: widget.selected,
        label: widget.label,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onTap,
          onLongPress: widget.onLongPress == null
              ? null
              : () {
                  HapticFeedback.mediumImpact();
                  widget.onLongPress!();
                },
          onTapDown: widget.onTap == null ? null : (_) => _set(true),
          onTapUp: (_) => _set(false),
          onTapCancel: () => _set(false),
          child: AnimatedScale(scale: _down && !context.still ? widget.depth : 1, duration: Motion.quick, curve: Motion.ease, child: widget.child),
        ),
      );
}

enum Tone { strong, soft, plain, danger }

class BigButton extends StatelessWidget {
  const BigButton(this.text, {super.key, required this.onTap, this.icon, this.tone = Tone.strong, this.busy = false, this.small = false, this.leading});

  final String text;
  final VoidCallback? onTap;
  final IconData? icon;
  final Widget? leading;
  final Tone tone;
  final bool busy;
  final bool small;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    final (back, front) = switch (tone) {
      Tone.strong => (c.accent, c.accentInk),
      Tone.soft => (c.accentSoft, c.isOn(c.accentSoft)),
      Tone.plain => (c.surface, c.ink),
      Tone.danger => (c.dangerSoft, c.danger),
    };
    final off = onTap == null && !busy;
    return Press(
      onTap: busy ? null : onTap,
      child: AnimatedOpacity(
        duration: Motion.quick,
        opacity: off ? 0.45 : 1,
        child: Container(
          constraints: BoxConstraints(minHeight: small ? 44 : 56),
          padding: EdgeInsets.symmetric(horizontal: small ? 16 : 22, vertical: small ? 8 : 12),
          decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(small ? 15 : 19)),
          alignment: Alignment.center,
          child: AnimatedSwitcher(
            duration: Motion.quick,
            child: busy
                ? SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.6, color: front))
                : Row(
                    mainAxisSize: MainAxisSize.min,
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      if (leading case final leading?) ...[leading, const SizedBox(width: 10)],
                      if (icon case final icon?) ...[Icon(icon, size: small ? 18 : 21, color: front), SizedBox(width: small ? 8 : 10)],
                      Flexible(child: Text(text, textAlign: TextAlign.center, style: (small ? Type.label : Type.name.copyWith(fontWeight: FontWeight.w700)).copyWith(color: front))),
                    ],
                  ),
          ),
        ),
      ),
    );
  }
}

extension on Tokens {
  Color isOn(Color back) => back == accentSoft ? (bg == Tokens.dark.bg ? Color.lerp(accent, ink, 0.25)! : accent) : ink;
}

class RoundButton extends StatelessWidget {
  const RoundButton(this.icon, {super.key, required this.label, required this.onTap, this.size = 46, this.back, this.front});

  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final double size;
  final Color? back;
  final Color? front;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: label,
        excludeFromSemantics: true,
        child: Press(
          onTap: onTap,
          label: label,
          depth: 0.9,
          child: Container(
            width: size,
            height: size,
            decoration: BoxDecoration(color: back ?? context.c.surface, shape: BoxShape.circle),
            child: Icon(icon, size: size * 0.46, color: onTap == null ? context.c.muted.withValues(alpha: 0.5) : front ?? context.c.ink),
          ),
        ),
      );
}

/// A choice in a row of choices.
class Pick extends StatelessWidget {
  const Pick(this.text, {super.key, required this.on, required this.onTap, this.icon});

  final String text;
  final bool on;
  final VoidCallback onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Press(
      selected: on,
      depth: 0.94,
      onTap: () {
        HapticFeedback.selectionClick();
        onTap();
      },
      child: AnimatedContainer(
        duration: Motion.quick,
        constraints: const BoxConstraints(minHeight: 44),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        decoration: BoxDecoration(color: on ? c.accent : c.surface, borderRadius: BorderRadius.circular(15)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon case final icon?) ...[Icon(icon, size: 18, color: on ? c.accentInk : c.muted), const SizedBox(width: 8)],
            Flexible(child: Text(text, style: Type.label.copyWith(fontSize: 15, color: on ? c.accentInk : c.ink))),
          ],
        ),
      ),
    );
  }
}

/// A quiet panel that groups things.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(18), this.color, this.radius = 24});

  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? color;
  final double radius;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: padding,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: color ?? context.c.surface, borderRadius: BorderRadius.circular(radius)),
        child: child,
      );
}

/// Soft colours behind the pictures, one per aisle, so that a list is easy to scan.
const _tints = <String, (Color light, Color dark)>{
  'Grains': (Color(0xFFFFF1D6), Color(0xFF33270F)),
  'Pulses': (Color(0xFFFFE9CF), Color(0xFF35230D)),
  'Spices': (Color(0xFFFFE1DA), Color(0xFF3A1A12)),
  'Oils': (Color(0xFFFFF4C2), Color(0xFF332C08)),
  'Dairy': (Color(0xFFE2F0FF), Color(0xFF10263C)),
  'Snacks': (Color(0xFFFCE5F1), Color(0xFF381A2A)),
  'Beverages': (Color(0xFFF3E6DB), Color(0xFF2E2118)),
  'Vegetables': (Color(0xFFE0F5DC), Color(0xFF142E14)),
  'Fruits': (Color(0xFFFFE4DF), Color(0xFF391916)),
  'Personal Care': (Color(0xFFEAE6FF), Color(0xFF221C40)),
  'Household': (Color(0xFFDDF4F3), Color(0xFF0E2E2D)),
};
const _otherTint = (Color(0xFFE9ECE6), Color(0xFF272523));

Color tintOf(BuildContext context, String category) {
  final (light, dark) = _tints[category] ?? _otherTint;
  return context.isDark ? dark : light;
}

String categoryArt(String category) => 'category-${category.toLowerCase().replaceAll(' ', '-')}';

/// A drawing from assets/art.
class Art extends StatelessWidget {
  const Art(this.name, {super.key, required this.size, this.moving = false});

  final String name;
  final double size;

  /// Turned or grown pictures are drawn anew each time. Others are kept as an image, which is cheaper in a list.
  final bool moving;

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: size,
        child: createCompatVectorGraphic(
          loader: AssetBytesLoader('assets/art/$name.svg'),
          excludeFromSemantics: true,
          strategy: moving ? RenderingStrategy.picture : RenderingStrategy.raster,
          errorBuilder: (_, _, _) => const SizedBox.shrink(),
        ),
      );
}

/// The picture of an item on the colour of its aisle.
class ItemTile extends StatelessWidget {
  const ItemTile({super.key, required this.art, required this.category, this.size = 54, this.faded = false});

  final String art;
  final String category;
  final double size;
  final bool faded;

  @override
  Widget build(BuildContext context) => AnimatedOpacity(
        duration: Motion.normal,
        opacity: faded ? 0.45 : 1,
        child: Container(
          width: size,
          height: size,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: tintOf(context, category), borderRadius: BorderRadius.circular(size * 0.32)),
          child: Art(art, size: size * 0.66),
        ),
      );
}

/// How full the budget is, or how far the shopping got.
class Meter extends StatelessWidget {
  const Meter(this.value, {super.key, this.color, this.track, this.height = 10});

  final double value;
  final Color? color;
  final Color? track;
  final double height;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: value.clamp(0, 1)),
        duration: context.still ? Duration.zero : Motion.slow,
        curve: Motion.ease,
        builder: (context, shown, _) => Container(
          height: height,
          decoration: BoxDecoration(color: track ?? context.c.raised, borderRadius: BorderRadius.circular(height)),
          alignment: AlignmentDirectional.centerStart,
          child: FractionallySizedBox(
            widthFactor: shown,
            heightFactor: 1,
            child: DecoratedBox(decoration: BoxDecoration(color: color ?? context.c.accent, borderRadius: BorderRadius.circular(height))),
          ),
        ),
      );
}

/// A number that rolls to its new value.
class Rolling extends StatelessWidget {
  const Rolling(this.value, {super.key, required this.format, this.style});

  final double value;
  final String Function(double value) format;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
        tween: Tween(end: value),
        duration: context.still ? Duration.zero : Motion.slow,
        curve: Motion.ease,
        builder: (context, shown, _) => Semantics(label: format(value), excludeSemantics: true, child: Text(format(shown), style: style, maxLines: 1)),
      );
}

/// One line of text that gets a little smaller where a language needs longer words, before anything is cut off.
class OneLine extends StatelessWidget {
  const OneLine(this.text, {super.key, this.style, this.least = 0.72, this.align = AlignmentDirectional.centerStart});

  final String text;
  final TextStyle? style;

  /// How small it may get, as a part of its size.
  final double least;
  final AlignmentGeometry align;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, room) => FittedBox(
          fit: BoxFit.scaleDown,
          alignment: align,
          child: ConstrainedBox(
            constraints: BoxConstraints(maxWidth: room.maxWidth / least),
            child: Text(text, maxLines: 1, overflow: TextOverflow.ellipsis, style: style),
          ),
        ),
      );
}

/// Text whose longest word fits on one line. A long word makes the letters smaller, so that no word is broken in two.
class WholeWords extends StatelessWidget {
  const WholeWords(this.text, {super.key, required this.style, this.lines = 2, this.align});

  final String text;
  final TextStyle style;
  final int lines;
  final TextAlign? align;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, room) {
        final painter = TextPainter(
          text: TextSpan(text: text, style: style),
          textDirection: Directionality.of(context),
          textScaler: MediaQuery.textScalerOf(context),
        )..layout();
        final word = painter.minIntrinsicWidth;
        painter.dispose();
        return Text(
          text,
          maxLines: lines,
          textAlign: align,
          overflow: TextOverflow.ellipsis,
          style: word <= room.maxWidth ? style : style.copyWith(fontSize: style.fontSize! * max(0.7, room.maxWidth / word * 0.99)),
        );
      });
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.trailing, this.padding = const EdgeInsets.fromLTRB(4, 26, 4, 12)});

  final String text;
  final Widget? trailing;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => Padding(
        padding: padding,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Expanded(child: Semantics(header: true, child: Text(text, style: Type.heading))),
            if (trailing case final trailing?) DefaultTextStyle(style: Type.label.copyWith(color: context.c.muted), child: trailing),
          ],
        ),
      );
}

/// A line that opens something.
class RowButton extends StatelessWidget {
  const RowButton({super.key, required this.icon, required this.title, this.text, this.value, this.onTap, this.danger = false, this.leading, this.trailing});

  final IconData icon;
  final String title;
  final String? text;
  final String? value;
  final VoidCallback? onTap;
  final bool danger;
  final Widget? leading;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final c = context.c;
    return Press(
      onTap: onTap,
      depth: 0.985,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
        child: Row(
          children: [
            leading ??
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(color: danger ? c.dangerSoft : c.raised, borderRadius: BorderRadius.circular(13)),
                  child: Icon(icon, size: 20, color: danger ? c.danger : c.ink),
                ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: Type.name.copyWith(color: danger ? c.danger : c.ink)),
                  if (text case final text?) Padding(padding: const EdgeInsets.only(top: 2), child: Text(text, style: Type.small.copyWith(color: c.muted))),
                ],
              ),
            ),
            if (value case final value?) ...[
              const SizedBox(width: 10),
              ConstrainedBox(constraints: const BoxConstraints(maxWidth: 130), child: Text(value, textAlign: TextAlign.end, style: Type.label.copyWith(color: c.muted))),
            ],
            if (trailing case final trailing?) ...[const SizedBox(width: 10), trailing] else if (onTap != null) ...[
              const SizedBox(width: 6),
              Icon(Directionality.of(context) == TextDirection.rtl ? LucideIcons.chevronLeft : LucideIcons.chevronRight, size: 18, color: c.muted),
            ],
          ],
        ),
      ),
    );
  }
}

/// Lines under each other in one panel.
class RowGroup extends StatelessWidget {
  const RowGroup(this.children, {super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Panel(
        padding: const EdgeInsets.symmetric(vertical: 5),
        child: Column(
          children: [
            for (final (i, child) in children.indexed) ...[
              if (i > 0) Padding(padding: const EdgeInsetsDirectional.only(start: 70), child: Divider(color: context.c.line)),
              child,
            ],
          ],
        ),
      );
}

/// Opens a sheet from the bottom that grows with its content and makes room for the keyboard.
Future<T?> showSheet<T>(BuildContext context, {required WidgetBuilder builder, bool scroll = true}) {
  // A sheet sits above the page it came from, so it has to bring that page's colours along.
  final theme = Theme.of(context);
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (context) => Theme(
      data: theme,
      child: Builder(builder: (context) {
        final body = Padding(
          padding: EdgeInsets.fromLTRB(20, 0, 20, 20 + MediaQuery.viewPaddingOf(context).bottom),
          child: builder(context),
        );
        return Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
          child: scroll ? SingleChildScrollView(child: body) : body,
        );
      }),
    ),
  );
}

class SheetTitle extends StatelessWidget {
  const SheetTitle(this.title, {super.key, this.text});

  final String title;
  final String? text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(header: true, child: Text(title, style: Type.title.copyWith(fontSize: 25, height: 1.2))),
            if (text case final text?) Padding(padding: const EdgeInsets.only(top: 6), child: Text(text, style: Type.body.copyWith(color: context.c.muted))),
          ],
        ),
      );
}

/// Asks before something that cannot be taken back.
Future<bool> confirm(BuildContext context, {required String title, String? text, required String action}) async =>
    await showSheet<bool>(
      context,
      builder: (context) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SheetTitle(title, text: text),
          BigButton(action, tone: Tone.danger, onTap: () => Navigator.pop(context, true)),
          const SizedBox(height: 10),
          BigButton(context.s.cancel, tone: Tone.plain, onTap: () => Navigator.pop(context, false)),
        ],
      ),
    ) ??
    false;

void toast(BuildContext context, String text, {String? action, VoidCallback? onAction}) {
  final messenger = ScaffoldMessenger.of(context)..clearSnackBars();
  messenger.showSnackBar(SnackBar(
    content: Text(text, maxLines: 3, overflow: TextOverflow.ellipsis),
    duration: Duration(seconds: action == null ? 3 : 5),
    persist: false,
    action: action == null ? null : SnackBarAction(label: action, onPressed: onAction!),
  ));
}

/// Fades and lifts things in, one after another.
class Entrance extends StatefulWidget {
  const Entrance({super.key, required this.child, this.order = 0, this.from = const Offset(0, 18)});

  final Widget child;
  final int order;
  final Offset from;

  @override
  State<Entrance> createState() => _EntranceState();
}

class _EntranceState extends State<Entrance> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: Motion.slow);

  @override
  void initState() {
    super.initState();
    Future.delayed(Duration(milliseconds: 45 * widget.order), () {
      if (mounted) _controller.forward();
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (context.still) return widget.child;
    final curve = CurvedAnimation(parent: _controller, curve: Motion.ease);
    return AnimatedBuilder(
      animation: curve,
      child: widget.child,
      builder: (context, child) => Opacity(opacity: curve.value, child: Transform.translate(offset: widget.from * (1 - curve.value), child: child)),
    );
  }
}

/// What a screen shows before there is anything on it.
class Nothing extends StatelessWidget {
  const Nothing({super.key, required this.picture, required this.title, required this.text, this.children = const []});

  final Widget picture;
  final String title;
  final String text;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Entrance(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 24),
          child: Column(
            children: [
              picture,
              const SizedBox(height: 22),
              Text(title, textAlign: TextAlign.center, style: Type.title.copyWith(fontSize: 25, height: 1.2)),
              const SizedBox(height: 8),
              ConstrainedBox(constraints: const BoxConstraints(maxWidth: 340), child: Text(text, textAlign: TextAlign.center, style: Type.body.copyWith(color: context.c.muted))),
              if (children.isNotEmpty) const SizedBox(height: 24),
              ...children,
            ],
          ),
        ),
      );
}

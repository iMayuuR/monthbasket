import 'dart:math';

import 'package:material_ui/material_ui.dart';

import 'prefs.dart';
import 'theme.dart';
import 'widgets.dart';

const brandOrange = Color(0xFFF77E2D);

/// The basket of the logo, drawn on a square of 512.
abstract final class _Basket {
  static final handles = Path()
    ..moveTo(152, 214)
    ..lineTo(216, 106)
    ..moveTo(360, 214)
    ..lineTo(296, 106);
  static final front = Path()
    ..addRRect(RRect.fromLTRBR(68, 188, 444, 254, const Radius.circular(24)))
    ..moveTo(98, 274)
    ..lineTo(414, 274)
    ..lineTo(385, 396)
    ..arcToPoint(const Offset(344, 428), radius: const Radius.circular(42))
    ..lineTo(168, 428)
    ..arcToPoint(const Offset(127, 396), radius: const Radius.circular(42))
    ..close();
  static final tick = Path()
    ..moveTo(196, 346)
    ..lineTo(238, 388)
    ..lineTo(318, 306);
}

class _BasketPainter extends CustomPainter {
  const _BasketPainter({required this.color, this.tick, this.handles = true, this.front = true, this.ticked = 1});

  final Color color;
  final Color? tick;
  final bool handles;
  final bool front;

  /// How much of the tick is drawn.
  final double ticked;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 512);
    Paint line(Color color, double width) => Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    if (handles) canvas.drawPath(_Basket.handles, line(color, 34));
    if (!front) return;
    canvas.drawPath(_Basket.front, Paint()..color = color);
    if (tick case final tick? when ticked > 0) {
      final metric = _Basket.tick.computeMetrics().first;
      canvas.drawPath(metric.extractPath(0, metric.length * ticked), line(tick, 36));
    }
  }

  @override
  bool shouldRepaint(_BasketPainter old) => old.color != color || old.tick != tick || old.ticked != ticked || old.front != front || old.handles != handles;
}

class Logo extends StatelessWidget {
  const Logo({super.key, this.size = 64});

  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: brandOrange, borderRadius: BorderRadius.circular(size * 0.2266)),
        child: const CustomPaint(painter: _BasketPainter(color: Colors.white, tick: brandOrange)),
      );
}

/// Where things stick out of the basket, on the same square of 512, and how far they lean.
const _spots = [
  (x: 256.0, y: 118.0, turn: -0.06),
  (x: 148.0, y: 142.0, turn: -0.28),
  (x: 364.0, y: 142.0, turn: 0.26),
  (x: 200.0, y: 36.0, turn: -0.16),
  (x: 312.0, y: 36.0, turn: 0.18),
];

/// A basket with things from the list in it. They drop in one by one and then sway a little.
class BasketScene extends StatefulWidget {
  const BasketScene(this.arts, {super.key, required this.size, this.color = Colors.white, this.tick, this.moving = true});

  final List<String> arts;
  final double size;
  final Color color;
  final Color? tick;
  final bool moving;

  @override
  State<BasketScene> createState() => _BasketSceneState();
}

class _BasketSceneState extends State<BasketScene> with SingleTickerProviderStateMixin {
  late final _sway = AnimationController(vsync: this, duration: const Duration(seconds: 5));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    widget.moving && !context.still ? _sway.repeat() : _sway.stop();
  }

  @override
  void dispose() {
    _sway.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final unit = widget.size / 512;
    final arts = widget.arts.take(_spots.length).toList();
    return ExcludeSemantics(
      child: SizedBox.square(
        dimension: widget.size,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Positioned.fill(child: CustomPaint(painter: _BasketPainter(color: widget.color, front: false))),
            // The back row first, so that the front row covers it.
            for (final i in [3, 4, 1, 2, 0].where((i) => i < arts.length))
              Positioned(
                key: ValueKey(arts[i]),
                left: (_spots[i].x - 82) * unit,
                top: (_spots[i].y - 82) * unit,
                child: TweenAnimationBuilder<double>(
                  tween: Tween(begin: context.still ? 1 : 0, end: 1),
                  duration: Duration(milliseconds: 460 + 110 * i),
                  curve: Interval(0.18 * i / 2, 1, curve: Curves.easeOutBack),
                  builder: (context, shown, child) => Opacity(
                    opacity: shown.clamp(0, 1),
                    child: Transform.translate(offset: Offset(0, -150 * unit * (1 - shown)), child: child),
                  ),
                  child: AnimatedBuilder(
                    animation: _sway,
                    builder: (context, child) {
                      final wave = sin((_sway.value + i * 0.23) * 2 * pi);
                      return Transform.translate(offset: Offset(0, 5 * unit * wave), child: Transform.rotate(angle: _spots[i].turn + 0.03 * wave, child: child));
                    },
                    child: Art(arts[i], size: 164 * unit, moving: true),
                  ),
                ),
              ),
            Positioned.fill(
              child: TweenAnimationBuilder<double>(
                tween: Tween(begin: context.still ? 1 : 0, end: 1),
                duration: const Duration(milliseconds: 1100),
                curve: const Interval(0.55, 1, curve: Motion.ease),
                builder: (context, ticked, _) => CustomPaint(painter: _BasketPainter(color: widget.color, tick: widget.tick, ticked: ticked, handles: false)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

const faces = 20;
const _faceBacks = [Color(0xFFFFD9A8), Color(0xFFBFE3FF), Color(0xFFE2D5FF), Color(0xFFC9EFC5), Color(0xFFFFCFDA), Color(0xFFFFE78F)];

/// The picture of a person.
class Face extends StatelessWidget {
  const Face(this.avatar, {super.key, this.size = 44, this.ring});

  final int avatar;
  final double size;
  final Color? ring;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: _faceBacks[avatar % _faceBacks.length],
          shape: BoxShape.circle,
          border: ring == null ? null : Border.all(color: ring!, width: max(2, size * 0.06), strokeAlign: BorderSide.strokeAlignOutside),
        ),
        child: Art('face-${avatar % faces}', size: size * 0.74),
      );
}

const _makerBack = Color(0xFF0E743A);
const _shopperBack = Color(0xFF7C5CD6);

Color roleColor(BuildContext context, Role role) => role == Role.shopper ? _shopperBack : (context.isDark ? brandOrange : _makerBack);

/// A notepad for who writes the list, a basket for who buys.
class RoleAvatar extends StatelessWidget {
  const RoleAvatar(this.role, {super.key, this.size = 46});

  final Role role;
  final double size;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: roleColor(context, role), borderRadius: BorderRadius.circular(size * 0.3)),
        child: Art(role.name, size: size),
      );
}

/// Falls once over the whole screen, for a finished shopping trip.
class Confetti extends StatefulWidget {
  const Confetti({super.key});

  @override
  State<Confetti> createState() => _ConfettiState();
}

class _ConfettiState extends State<Confetti> with SingleTickerProviderStateMixin {
  late final _fall = AnimationController(vsync: this, duration: const Duration(milliseconds: 2600))..forward();

  @override
  void dispose() {
    _fall.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => context.still
      ? const SizedBox.shrink()
      : IgnorePointer(child: RepaintBoundary(child: CustomPaint(size: Size.infinite, painter: _ConfettiPainter(_fall))));
}

class _ConfettiPainter extends CustomPainter {
  _ConfettiPainter(this.fall) : super(repaint: fall);

  final Animation<double> fall;
  static const _colors = [brandOrange, Color(0xFFFFD45C), Color(0xFF7ED492), Color(0xFF9F83F5), Color(0xFFFF7A9C), Color(0xFF6CC4FF)];

  @override
  void paint(Canvas canvas, Size size) {
    final random = Random(7);
    final t = fall.value;
    for (var i = 0; i < 90; i++) {
      final (x, delay, speed, drift, turn) = (random.nextDouble(), random.nextDouble() * 0.3, 0.75 + random.nextDouble() * 0.6, random.nextDouble() - 0.5, random.nextDouble() * 12);
      final age = ((t - delay) / (1 - delay)).clamp(0.0, 1.0);
      if (age == 0) continue;
      final position = Offset(size.width * (x + 0.12 * drift * sin(age * 9 + i)), size.height * (-0.08 + 1.2 * speed * age * age + 0.25 * age));
      canvas
        ..save()
        ..translate(position.dx, position.dy)
        ..rotate(turn * age)
        ..scale(1, cos(age * 14 + i).abs() * 0.8 + 0.2);
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: 9, height: i.isEven ? 14 : 9), const Radius.circular(2.5)),
        Paint()..color = _colors[i % _colors.length].withValues(alpha: (1.25 - age * 1.1).clamp(0, 1)),
      );
      canvas.restore();
    }
  }

  @override
  bool shouldRepaint(_ConfettiPainter old) => false;
}

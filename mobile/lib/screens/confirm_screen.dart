import 'package:flutter/material.dart';
import '../models/kiosk_state.dart';
import '../services/api_service.dart';
import 'keypad_screen.dart';

class ConfirmScreen extends StatefulWidget {
  final IdentifyResult identifyResult;
  final List<TaskAssignment> tasks;
  final ApiService api;
  final String pin;

  const ConfirmScreen({
    super.key,
    required this.identifyResult,
    required this.tasks,
    required this.api,
    required this.pin,
  });

  @override
  State<ConfirmScreen> createState() => _ConfirmScreenState();
}

class _ConfirmScreenState extends State<ConfirmScreen> {
  bool _loading = false;
  String? _resultMessage;
  bool _success = false;
  bool _showTasks = false;

  Future<void> _clockAction() async {
    setState(() => _loading = true);
    try {
      if (widget.identifyResult.state == ClockState.clockedOut) {
        await widget.api.clockIn(widget.identifyResult.employeeId, widget.pin);
        setState(() {
          _resultMessage = 'EINGESTEMPELT';
          _success = true;
        });
      } else {
        await widget.api.clockOut(widget.identifyResult.employeeId, widget.pin);
        setState(() {
          _resultMessage = 'AUSGESTEMPELT';
          _success = true;
        });
      }
    } catch (e) {
      setState(() {
        _resultMessage = 'FEHLGESCHLAGEN';
        _success = false;
      });
    } finally {
      setState(() => _loading = false);
      if (_success) {
        await Future.delayed(const Duration(seconds: 3));
        if (mounted) {
          Navigator.pushReplacement(
            context,
            MaterialPageRoute(builder: (_) => const KeypadScreen()),
          );
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final result = widget.identifyResult;

    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: _resultMessage != null
              ? _buildResult(theme)
              : Column(
                  children: [
                    const Spacer(flex: 2),
                    Container(
                      width: 100,
                      height: 100,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: theme.colorScheme.primary, width: 2),
                      ),
                      child: Icon(
                        Icons.person_outline,
                        size: 52,
                        color: theme.colorScheme.primary,
                      ),
                    ),
                    const SizedBox(height: 20),
                    Text(
                      result.displayName.toUpperCase(),
                      style: TextStyle(
                        fontSize: 26,
                        fontWeight: FontWeight.w700,
                        color: theme.colorScheme.primary,
                        letterSpacing: 2,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      result.state == ClockState.clockedIn
                          ? 'EINGESTEMPELT SEIT ${_formatTime(result.clockedInAt!)}'
                          : 'DERZEIT NICHT EINGESTEMPELT',
                      style: TextStyle(
                        fontSize: 13,
                        color: theme.colorScheme.secondary,
                        letterSpacing: 1.5,
                      ),
                    ),
                    const Spacer(),
                    if (widget.tasks.isNotEmpty && !_showTasks)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: TextButton.icon(
                          onPressed: () => setState(() => _showTasks = true),
                          icon: Icon(Icons.checklist, color: theme.colorScheme.secondary),
                          label: Text(
                            '${widget.tasks.length} OFFENE AUFGABEN',
                            style: TextStyle(color: theme.colorScheme.secondary, letterSpacing: 1),
                          ),
                        ),
                      ),
                    SizedBox(
                      width: double.infinity,
                      height: 64,
                      child: FilledButton.icon(
                        onPressed: _loading ? null : _clockAction,
                        icon: _loading
                            ? const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                            : Icon(result.state == ClockState.clockedIn ? Icons.logout : Icons.login),
                        label: Text(
                          result.state == ClockState.clockedIn ? 'AUSSTEMPELN' : 'EINSTEMPELN',
                          style: const TextStyle(fontSize: 20, letterSpacing: 2),
                        ),
                        style: FilledButton.styleFrom(
                          backgroundColor: result.state == ClockState.clockedIn
                              ? theme.colorScheme.secondary
                              : theme.colorScheme.primary,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        ),
                      ),
                    ),
                    const Spacer(),
                  ],
                ),
        ),
      ),
    );
  }

  Widget _buildResult(ThemeData theme) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.check_circle_outline,
            size: 72,
            color: _success ? theme.colorScheme.primary : theme.colorScheme.tertiary,
          ),
          const SizedBox(height: 16),
          Text(
            _resultMessage!,
            style: TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w700,
              color: _success ? theme.colorScheme.primary : theme.colorScheme.tertiary,
              letterSpacing: 3,
            ),
          ),
          if (_success) ...[
            const SizedBox(height: 16),
            Text('WEITERLEITUNG...', style: TextStyle(color: theme.colorScheme.secondary, letterSpacing: 2, fontSize: 12)),
          ] else ...[
            const SizedBox(height: 24),
            FilledButton(
              onPressed: () {
                Navigator.pushReplacement(
                  context,
                  MaterialPageRoute(builder: (_) => const KeypadScreen()),
                );
              },
              child: const Text('ZURÜCK'),
            ),
          ],
        ],
      ),
    );
  }

  String _formatTime(DateTime dt) {
    return '${dt.hour.toString().padLeft(2, '0')}:${dt.minute.toString().padLeft(2, '0')} Uhr';
  }
}

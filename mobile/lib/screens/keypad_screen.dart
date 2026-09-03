import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/api_service.dart';
import '../services/storage_service.dart';
import 'confirm_screen.dart';
import 'settings_screen.dart';

class KeypadScreen extends StatefulWidget {
  const KeypadScreen({super.key});

  @override
  State<KeypadScreen> createState() => _KeypadScreenState();
}

class _KeypadScreenState extends State<KeypadScreen> {
  final _pin = <String>[];
  final _storage = StorageService();
  bool _loading = false;
  String? _error;
  String _companyName = '';
  String _locationName = '';

  @override
  void initState() {
    super.initState();
    _loadDeviceInfo();
  }

  Future<void> _loadDeviceInfo() async {
    final company = await _storage.getCompanyName();
    final location = await _storage.getLocationName();
    if (mounted) {
      setState(() {
        _companyName = company ?? '';
        _locationName = location ?? '';
      });
    }
  }

  Future<ApiService> _buildApi() async {
    final url = await _storage.getApiUrl();
    final token = await _storage.getDeviceToken();
    return ApiService(baseUrl: url!, deviceToken: token);
  }

  void _onDigit(String digit) {
    if (_pin.length >= 6 || _loading) return;
    setState(() {
      _pin.add(digit);
      _error = null;
    });
    if (_pin.length >= 4) {
      _identify();
    }
  }

  void _onDelete() {
    if (_pin.isEmpty || _loading) return;
    setState(() => _pin.removeLast());
  }

  Future<void> _identify() async {
    setState(() => _loading = true);
    try {
      final api = await _buildApi();
      final result = await api.identify(_pin.join());
      if (!mounted) return;
      final tasks = await api.getTasks(result.employeeId);
      if (!mounted) return;

      Navigator.pushReplacement(
        context,
        MaterialPageRoute(
          builder: (_) => ConfirmScreen(
            identifyResult: result,
            tasks: tasks,
            api: api,
            pin: _pin.join(),
          ),
        ),
      );
    } catch (e) {
      setState(() {
        _error = 'Ungültige PIN';
        _pin.clear();
        _loading = false;
      });
    }
  }

  Future<void> _openSettings() async {
    final result = await Navigator.push<bool>(
      context,
      MaterialPageRoute(builder: (_) => const SettingsScreen()),
    );
    if (result == true && mounted) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const KeypadScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            _buildHeader(theme),
            const Spacer(),
            _buildPinDisplay(theme),
            const SizedBox(height: 8),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 16),
                child: Text(_error!, style: TextStyle(color: theme.colorScheme.tertiary, fontSize: 16, fontWeight: FontWeight.w500, letterSpacing: 1)),
              ),
            if (_loading) const Padding(
              padding: EdgeInsets.only(bottom: 16),
              child: CircularProgressIndicator(color: Color(0xFF0B6C00)),
            ),
            const Spacer(),
            _buildKeypad(theme),
            const SizedBox(height: 24),
          ],
        ),
      ),
    );
  }

  Widget _buildHeader(ThemeData theme) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 8, 0),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _companyName.toUpperCase(),
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 15,
                    color: theme.colorScheme.primary,
                    letterSpacing: 2,
                  ),
                ),
                if (_locationName.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      _locationName.toUpperCase(),
                      style: TextStyle(color: theme.colorScheme.secondary, fontSize: 11, letterSpacing: 1.5),
                    ),
                  ),
              ],
            ),
          ),
          IconButton(
            icon: Icon(Icons.settings_outlined, color: theme.colorScheme.secondary),
            onPressed: _openSettings,
            tooltip: 'Einstellungen',
          ),
        ],
      ),
    );
  }

  Widget _buildPinDisplay(ThemeData theme) {
    return Column(
      children: [
        Text(
          'PIN EINGEBEN',
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: theme.colorScheme.secondary,
            letterSpacing: 3,
          ),
        ),
        const SizedBox(height: 20),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: List.generate(6, (i) {
            final filled = i < _pin.length;
            return Container(
              width: 18,
              height: 18,
              margin: const EdgeInsets.symmetric(horizontal: 7),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: filled ? theme.colorScheme.primary : Colors.transparent,
                border: Border.all(
                  color: filled ? theme.colorScheme.primary : theme.colorScheme.secondary.withValues(alpha: 0.4),
                  width: 2,
                ),
              ),
            );
          }),
        ),
      ],
    );
  }

  Widget _buildKeypad(ThemeData theme) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 48),
      child: Column(
        children: [
          for (var row = 0; row < 3; row++)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                children: [
                  for (var col = 1; col <= 3; col++)
                    Expanded(child: _buildKeyButton('${row * 3 + col}', theme)),
                ],
              ),
            ),
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 5),
            child: Row(
              children: [
                Expanded(child: Container()),
                Expanded(child: _buildKeyButton('0', theme)),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.all(4),
                    child: SizedBox(
                      height: 64,
                      child: OutlinedButton(
                        onPressed: _onDelete,
                        style: OutlinedButton.styleFrom(
                          side: BorderSide(color: theme.colorScheme.secondary.withValues(alpha: 0.4)),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          foregroundColor: theme.colorScheme.primary,
                        ),
                        child: const Icon(Icons.backspace_outlined, size: 26),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildKeyButton(String digit, ThemeData theme) {
    return Padding(
      padding: const EdgeInsets.all(4),
      child: SizedBox(
        height: 64,
        child: OutlinedButton(
          onPressed: () => _onDigit(digit),
          style: OutlinedButton.styleFrom(
            side: BorderSide(color: theme.colorScheme.primary.withValues(alpha: 0.35)),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
            foregroundColor: theme.colorScheme.primary,
            backgroundColor: Colors.white,
          ),
          child: Text(
            digit,
            style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }
}

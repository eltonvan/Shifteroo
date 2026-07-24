import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../services/api_service.dart';
import '../services/storage_service.dart';
import 'keypad_screen.dart';

class PairingScreen extends StatefulWidget {
  const PairingScreen({super.key});

  @override
  State<PairingScreen> createState() => _PairingScreenState();
}

class _PairingScreenState extends State<PairingScreen> {
  final _codeController = TextEditingController();
  final _urlController = TextEditingController(text: 'http://192.168.1.100:8000/api');
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _codeController.dispose();
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _pair() async {
    final code = _codeController.text.trim().toUpperCase();
    final url = _urlController.text.trim().replaceAll(RegExp(r'/+$'), '');

    if (code.isEmpty || url.isEmpty) return;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final api = ApiService(baseUrl: url);
      final result = await api.pair(code);

      await StorageService().saveDeviceData(
        token: result['device_token'] as String,
        apiUrl: url,
        companyName: result['company_name'] as String,
        locationName: result['location_name'] as String,
      );

      if (!mounted) return;
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const KeypadScreen()),
      );
    } catch (e) {
      setState(() => _error = 'Kopplung fehlgeschlagen. Code prüfen oder Netzwerk verbinden.');
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(32),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 80,
                  height: 80,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    border: Border.all(color: theme.colorScheme.primary, width: 2),
                  ),
                  child: Icon(Icons.link, size: 40, color: theme.colorScheme.primary),
                ),
                const SizedBox(height: 20),
                Text(
                  'GERÄT KOPPELN',
                  style: theme.textTheme.headlineMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: theme.colorScheme.primary,
                    letterSpacing: 3,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Server-Adresse und Kopplungscode vom Manager eingeben.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: theme.colorScheme.secondary, fontSize: 13, letterSpacing: 0.5),
                ),
                const SizedBox(height: 32),
                TextField(
                  controller: _urlController,
                  decoration: InputDecoration(
                    labelText: 'SERVER-URL',
                    border: const OutlineInputBorder(),
                    prefixIcon: Icon(Icons.cloud, color: theme.colorScheme.secondary),
                    hintText: 'http://192.168.1.100:8000/api',
                    hintStyle: TextStyle(color: theme.colorScheme.secondary.withValues(alpha: 0.4)),
                  ),
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _codeController,
                  decoration: InputDecoration(
                    labelText: 'KOPPLUNGSCODE',
                    border: const OutlineInputBorder(),
                    prefixIcon: Icon(Icons.vpn_key, color: theme.colorScheme.secondary),
                    counterText: '',
                  ),
                  textCapitalization: TextCapitalization.characters,
                  maxLength: 8,
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 24, letterSpacing: 8, fontWeight: FontWeight.w700, color: theme.colorScheme.primary),
                  inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[A-Za-z0-9]'))],
                ),
                const SizedBox(height: 24),
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 16),
                    child: Text(
                      _error!,
                      style: TextStyle(color: theme.colorScheme.tertiary, letterSpacing: 0.5),
                      textAlign: TextAlign.center,
                    ),
                  ),
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: FilledButton.icon(
                    onPressed: _loading ? null : _pair,
                    icon: _loading
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.link),
                    label: Text(_loading ? 'KOPPELT...' : 'KOPPELN'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

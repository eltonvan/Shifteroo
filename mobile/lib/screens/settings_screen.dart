import 'package:flutter/material.dart';
import '../services/storage_service.dart';
import 'pairing_screen.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  String _companyName = '';
  String _locationName = '';
  String _apiUrl = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final s = StorageService();
    setState(() {
      _companyName = s.getCompanyName() as String? ?? '';
      _locationName = s.getLocationName() as String? ?? '';
      _apiUrl = s.getApiUrl() as String? ?? '';
    });
    // Actually load async
    final company = await s.getCompanyName();
    final location = await s.getLocationName();
    final url = await s.getApiUrl();
    if (mounted) {
      setState(() {
        _companyName = company ?? '';
        _locationName = location ?? '';
        _apiUrl = url ?? '';
      });
    }
  }

  Future<void> _unpair() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Gerät entkoppeln?'),
        content: const Text('Alle Gerätedaten werden gelöscht.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Abbrechen')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Entkoppeln')),
        ],
      ),
    );
    if (confirmed == true) {
      await StorageService().clear();
      if (mounted) {
        Navigator.pushReplacement(
          context,
          MaterialPageRoute(builder: (_) => const PairingScreen()),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('EINSTELLUNGEN')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            color: Colors.white,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
              side: BorderSide(color: theme.colorScheme.primary.withValues(alpha: 0.15)),
            ),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('UNTERNEHMEN', style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: theme.colorScheme.primary,
                    letterSpacing: 2,
                  )),
                  const SizedBox(height: 8),
                  Text(_companyName, style: const TextStyle(fontSize: 16)),
                  const SizedBox(height: 4),
                  Text(_locationName, style: TextStyle(color: theme.colorScheme.secondary)),
                  const SizedBox(height: 4),
                  Text(_apiUrl, style: TextStyle(color: theme.colorScheme.secondary.withValues(alpha: 0.6), fontSize: 12)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            color: Colors.white,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(8),
              side: BorderSide(color: theme.colorScheme.primary.withValues(alpha: 0.15)),
            ),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('INFO', style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: theme.colorScheme.primary,
                    letterSpacing: 2,
                  )),
                  const SizedBox(height: 8),
                  Text('TIMECLOCK KIOSK V1.0.0', style: TextStyle(color: theme.colorScheme.secondary, letterSpacing: 1)),
                ],
              ),
            ),
          ),
          const SizedBox(height: 32),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: _unpair,
              icon: Icon(Icons.link_off, color: theme.colorScheme.tertiary),
              label: Text('GERÄT ENTKOPPELN', style: TextStyle(color: theme.colorScheme.tertiary, letterSpacing: 1)),
              style: OutlinedButton.styleFrom(side: BorderSide(color: theme.colorScheme.tertiary)),
            ),
          ),
        ],
      ),
    );
  }
}

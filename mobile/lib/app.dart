import 'package:flutter/material.dart';
import 'screens/pairing_screen.dart';
import 'screens/keypad_screen.dart';
import 'services/storage_service.dart';

class TimeclockKioskApp extends StatelessWidget {
  const TimeclockKioskApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'TimeClock Kiosk',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: const ColorScheme.light(
          primary: Color(0xFF0B6C00),
          secondary: Color(0xFF929B1A),
          tertiary: Color(0xFFFF4AB0),
          surface: Color(0xFFCCE3DA),
          onPrimary: Color(0xFFFFFFFF),
          onSecondary: Color(0xFFFFFFFF),
          onSurface: Color(0xFF1A1A1A),
        ),
        useMaterial3: true,
        fontFamily: 'monospace',
        scaffoldBackgroundColor: const Color(0xFFF9F9F7),
        appBarTheme: const AppBarTheme(
          backgroundColor: Color(0xFFF9F9F7),
          foregroundColor: Color(0xFF0B6C00),
          elevation: 0,
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            backgroundColor: const Color(0xFF0B6C00),
            foregroundColor: const Color(0xFFFFFFFF),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            textStyle: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
          ),
        ),
        outlinedButtonTheme: OutlinedButtonThemeData(
          style: OutlinedButton.styleFrom(
            foregroundColor: const Color(0xFF0B6C00),
            side: const BorderSide(color: Color(0xFF0B6C00)),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
          focusedBorder: OutlineInputBorder(
            borderRadius: BorderRadius.circular(8),
            borderSide: const BorderSide(color: Color(0xFF0B6C00), width: 2),
          ),
        ),
      ),
      home: const StartupScreen(),
    );
  }
}

class StartupScreen extends StatefulWidget {
  const StartupScreen({super.key});

  @override
  State<StartupScreen> createState() => _StartupScreenState();
}

class _StartupScreenState extends State<StartupScreen> {
  @override
  void initState() {
    super.initState();
    _checkDevice();
  }

  Future<void> _checkDevice() async {
    final storage = StorageService();
    final token = await storage.getDeviceToken();
    final apiUrl = await storage.getApiUrl();

    if (!mounted) return;

    if (token != null && apiUrl != null) {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const KeypadScreen()),
      );
    } else {
      Navigator.pushReplacement(
        context,
        MaterialPageRoute(builder: (_) => const PairingScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: CircularProgressIndicator()),
    );
  }
}

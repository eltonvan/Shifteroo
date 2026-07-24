import 'package:flutter_secure_storage/flutter_secure_storage.dart';

class StorageService {
  static const _tokenKey = 'device_token';
  static const _apiUrlKey = 'api_url';
  static const _companyNameKey = 'company_name';
  static const _locationNameKey = 'location_name';

  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  Future<String?> getDeviceToken() => _storage.read(key: _tokenKey);
  Future<String?> getApiUrl() => _storage.read(key: _apiUrlKey);
  Future<String?> getCompanyName() => _storage.read(key: _companyNameKey);
  Future<String?> getLocationName() => _storage.read(key: _locationNameKey);

  Future<void> saveDeviceData({
    required String token,
    required String apiUrl,
    required String companyName,
    required String locationName,
  }) async {
    await _storage.write(key: _tokenKey, value: token);
    await _storage.write(key: _apiUrlKey, value: apiUrl);
    await _storage.write(key: _companyNameKey, value: companyName);
    await _storage.write(key: _locationNameKey, value: locationName);
  }

  Future<void> clear() async {
    await _storage.deleteAll();
  }
}

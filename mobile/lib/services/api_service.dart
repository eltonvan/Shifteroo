import 'package:dio/dio.dart';
import '../models/kiosk_state.dart';

class ApiService {
  final Dio _dio;

  ApiService({required String baseUrl, String? deviceToken})
      : _dio = Dio(BaseOptions(
          baseUrl: baseUrl,
          connectTimeout: const Duration(seconds: 10),
          receiveTimeout: const Duration(seconds: 15),
          headers: {
            if (deviceToken != null) 'X-Device-Token': deviceToken,
            'Content-Type': 'application/json',
          },
        ));

  Future<Map<String, dynamic>> pair(String code) async {
    final res = await _dio.post('/kiosk/pair/', data: {'code': code});
    return res.data as Map<String, dynamic>;
  }

  Future<IdentifyResult> identify(String pin) async {
    final res = await _dio.post('/kiosk/identify/', data: {'pin': pin});
    return IdentifyResult.fromJson(res.data as Map<String, dynamic>);
  }

  Future<Map<String, dynamic>> clockIn(int employeeId, String pin) async {
    final res = await _dio.post('/kiosk/clock-in/', data: {'employee_id': employeeId, 'pin': pin});
    return res.data as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> clockOut(int employeeId, String pin) async {
    final res = await _dio.post('/kiosk/clock-out/', data: {'employee_id': employeeId, 'pin': pin});
    return res.data as Map<String, dynamic>;
  }

  Future<List<TaskAssignment>> getTasks(int employeeId) async {
    final res = await _dio.get('/kiosk/tasks/', queryParameters: {'employee_id': employeeId});
    final data = res.data;
    if (data is List) {
      return data.map((e) => TaskAssignment.fromJson(e as Map<String, dynamic>)).toList();
    }
    return [];
  }

  Future<void> completeTaskItem(int itemId, bool completed) async {
    await _dio.patch('/task-assignment-items/$itemId/', data: {'is_completed': completed});
  }
}

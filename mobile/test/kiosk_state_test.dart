import 'package:flutter_test/flutter_test.dart';
import 'package:timeclock_kiosk/models/kiosk_state.dart';

void main() {
  group('IdentifyResult', () {
    test('parses clocked_out state', () {
      final json = <String, dynamic>{
        'employee_id': 1,
        'display_name': 'John Doe',
        'state': 'clocked_out',
      };
      final result = IdentifyResult.fromJson(json);
      expect(result.employeeId, 1);
      expect(result.displayName, 'John Doe');
      expect(result.state, ClockState.clockedOut);
      expect(result.openEntryId, isNull);
    });

    test('parses clocked_in state', () {
      final json = <String, dynamic>{
        'employee_id': 2,
        'display_name': 'Jane Smith',
        'state': 'clocked_in',
        'open_entry_id': 42,
        'clocked_in_at': '2026-07-24T09:00:00Z',
      };
      final result = IdentifyResult.fromJson(json);
      expect(result.employeeId, 2);
      expect(result.state, ClockState.clockedIn);
      expect(result.openEntryId, 42);
      expect(result.clockedInAt, isNotNull);
    });
  });

  group('TaskAssignment', () {
    test('parses from JSON', () {
      final json = <String, dynamic>{
        'id': 1,
        'template_name': 'Closing',
        'items': [
          {'id': 1, 'description': 'Lock doors', 'is_completed': false},
          {'id': 2, 'description': 'Turn off lights', 'is_completed': true},
        ],
      };
      final assignment = TaskAssignment.fromJson(json);
      expect(assignment.id, 1);
      expect(assignment.templateName, 'Closing');
      expect(assignment.items.length, 2);
      expect(assignment.items[0].description, 'Lock doors');
      expect(assignment.items[0].isCompleted, false);
      expect(assignment.items[1].isCompleted, true);
    });

    test('handles null items gracefully', () {
      final json = <String, dynamic>{
        'id': 2,
        'template_name': 'Cleaning',
      };
      final assignment = TaskAssignment.fromJson(json);
      expect(assignment.items, isEmpty);
    });
  });
}

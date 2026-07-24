enum KioskScreen { pairing, keypad, confirm, settings }

enum ClockState { unknown, clockedOut, clockedIn }

class IdentifyResult {
  final int employeeId;
  final String displayName;
  final ClockState state;
  final int? openEntryId;
  final DateTime? clockedInAt;

  IdentifyResult({
    required this.employeeId,
    required this.displayName,
    required this.state,
    this.openEntryId,
    this.clockedInAt,
  });

  factory IdentifyResult.fromJson(Map<String, dynamic> json) {
    return IdentifyResult(
      employeeId: json['employee_id'] as int,
      displayName: json['display_name'] as String,
      state: json['state'] == 'clocked_in' ? ClockState.clockedIn : ClockState.clockedOut,
      openEntryId: json['open_entry_id'] as int?,
      clockedInAt: json['clocked_in_at'] != null
          ? DateTime.parse(json['clocked_in_at'] as String)
          : null,
    );
  }
}

class TaskAssignmentItem {
  final int id;
  final String description;
  final bool isCompleted;

  TaskAssignmentItem({
    required this.id,
    required this.description,
    required this.isCompleted,
  });

  factory TaskAssignmentItem.fromJson(Map<String, dynamic> json) {
    return TaskAssignmentItem(
      id: json['id'] as int,
      description: json['description'] as String,
      isCompleted: json['is_completed'] as bool,
    );
  }
}

class TaskAssignment {
  final int id;
  final String templateName;
  final List<TaskAssignmentItem> items;

  TaskAssignment({
    required this.id,
    required this.templateName,
    required this.items,
  });

  factory TaskAssignment.fromJson(Map<String, dynamic> json) {
    return TaskAssignment(
      id: json['id'] as int,
      templateName: json['template_name'] as String? ?? '',
      items: (json['items'] as List<dynamic>?)
              ?.map((e) => TaskAssignmentItem.fromJson(e as Map<String, dynamic>))
              .toList() ??
          [],
    );
  }
}

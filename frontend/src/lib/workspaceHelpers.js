export function addAnnouncement(current, announcement) {
  const id = announcement._id || announcement.id;
  return [
    announcement,
    ...current.filter((item) => (item._id || item.id) !== id)
  ].slice(0, 30);
}

export function mergeAnnouncements(current, incoming) {
  const announcementsById = new Map();
  [...incoming, ...current].forEach((announcement) => {
    announcementsById.set(announcement._id || announcement.id, announcement);
  });
  return [...announcementsById.values()]
    .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
    .slice(0, 30);
}

export function upsertTask(current, task) {
  return [task, ...current.filter((item) => item._id !== task._id)];
}

export function getTaskAssigneeList(task) {
  const assignees = task?.assignedUsers?.length
    ? task.assignedUsers
    : [task?.assignedTo].filter(Boolean);
  return assignees
    .map((user) => user?.name)
    .filter(Boolean);
}

export function getTaskAssignees(task) {
  return getTaskAssigneeList(task).join(", ");
}

export function toggleAssigneeId(selectedIds, userId) {
  if (!userId) return selectedIds;
  return selectedIds.includes(userId)
    ? selectedIds.filter((id) => id !== userId)
    : [...selectedIds, userId];
}

export function formatDate(value) {
  if (!value) return "No due date";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "No due date"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

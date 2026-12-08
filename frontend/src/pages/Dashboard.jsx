import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/auth";
import { API_BASE_URL, apiDownload, apiRequest, ApiError } from "../lib/api";
import { connectSocket } from "../lib/socket";
import {
  addAnnouncement,
  formatDate,
  getTaskAssigneeList,
  mergeAnnouncements,
  toggleAssigneeId,
  upsertTask
} from "../lib/workspaceHelpers";
import "./Dashboard.css";

const blankEmployee = { name: "", email: "", password: "" };
const blankTask = {
  title: "",
  description: "",
  assignedTo: [],
  priority: "Medium",
  dueDate: "",
  aiGenerated: false
};
const assistantQuickPrompts = [
  "Summarize my tasks",
  "Show overdue or upcoming deadlines",
  "Show high priority tasks",
  "How do I use Pulsework?"
];

function Dashboard() {
  const navigate = useNavigate();
  const { session, signIn, signOut } = useAuth();
  const sessionRef = useRef(session);
  const isManager = session.user.role === "manager";
  const [section, setSection] = useState("Overview");
  const [employees, setEmployees] = useState([]);
  const [unassignedEmployees, setUnassignedEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [aiProvider, setAiProvider] = useState("");
  const [cloudinaryConfigured, setCloudinaryConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [profileUploading, setProfileUploading] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketError, setSocketError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState("");
  const [employeeForm, setEmployeeForm] = useState(blankEmployee);
  const [claimingUserId, setClaimingUserId] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState(null);
  const [taskForm, setTaskForm] = useState(blankTask);
  const [taskFile, setTaskFile] = useState(null);
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [assistantMessages, setAssistantMessages] = useState([
    {
      role: "assistant",
      content: "Hi! I'm your Pulsework AI Assistant. Ask me about your tasks, due dates, priorities, or how to use the workspace."
    }
  ]);
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantSending, setAssistantSending] = useState(false);
  const assistantTranscriptRef = useRef(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    let active = true;
    const loadWorkspace = async () => {
      try {
        const profileData = await apiRequest("/api/auth/me", { token: session.token });
        if (!active) return;
        const currentUser = profileData.user;
        if (currentUser.role !== "manager") {
          setEmployees([]);
          setUnassignedEmployees([]);
          setSection((current) => current === "Users" ? "Overview" : current);
        }
        const currentSession = sessionRef.current;
        signIn({
          ...currentSession,
          user: {
            ...currentSession.user,
            id: currentUser._id || currentUser.id || currentSession.user.id,
            name: currentUser.name,
            email: currentUser.email,
            role: currentUser.role,
            profileImage: currentUser.profileImage || ""
          }
        });

        const userIsAdmin = currentUser.role === "manager";
        const [taskData, usersData, announcementData, aiData] = await Promise.all([
          apiRequest("/api/tasks", { token: session.token }),
          userIsAdmin
            ? apiRequest("/api/employees", { token: session.token })
            : Promise.resolve({ employees: [] }),
          apiRequest("/api/announcements", { token: session.token }),
          apiRequest("/api/ai/status", { token: session.token })
        ]);
        if (!active) return;
        setTasks(taskData.tasks);
        setEmployees(usersData.employees);
        setUnassignedEmployees(usersData.unassignedEmployees || []);
        setAiProvider(aiData.provider);
        setCloudinaryConfigured(aiData.cloudinaryConfigured || false);
        setAnnouncements((current) => mergeAnnouncements(current, announcementData.announcements));
      } catch (requestError) {
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          signOut();
          navigate("/login", { replace: true });
          return;
        }
        setError(requestError.message || "Unable to load your workspace.");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadWorkspace();

    return () => {
      active = false;
    };
  }, [isManager, navigate, session.token, signIn, signOut]);

  useEffect(() => {
    let active = true;
    const socket = connectSocket(session.token);
    const refreshTasks = async () => {
      try {
        const data = await apiRequest("/api/tasks", { token: session.token });
        if (active) setTasks(data.tasks);
      } catch (requestError) {
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          signOut();
          navigate("/login", { replace: true });
          return;
        }
        setError(requestError.message || "Unable to refresh your tasks.");
      }
    };

    socket.on("connect", () => {
      setSocketConnected(true);
      setSocketError("");
      refreshTasks();
    });
    socket.on("disconnect", () => setSocketConnected(false));
    socket.on("connect_error", (connectError) => {
      setSocketConnected(false);
      setSocketError(connectError.message || "Live updates are unavailable.");
    });
    socket.on("announcement:new", (announcement) => {
      setAnnouncements((current) => addAnnouncement(current, announcement));
    });
    socket.on("task:assigned", (task) => {
      setTasks((current) => upsertTask(current, task));
      setNotice(`A task was assigned: ${task.title}`);
    });
    socket.on("task:updated", (task) => {
      setTasks((current) => upsertTask(current, task));
    });
    socket.on("task:deleted", ({ _id }) => {
      setTasks((current) => current.filter((task) => task._id !== _id));
    });
    socket.on("user:updated", (updatedUser) => {
      const currentSession = sessionRef.current;
      if (updatedUser.role !== "manager") {
        setEmployees([]);
        setUnassignedEmployees([]);
        setSection((current) => current === "Users" ? "Overview" : current);
      }
      signIn({
        ...currentSession,
        user: { ...currentSession.user, ...updatedUser, id: updatedUser._id || updatedUser.id }
      });
    });
    socket.on("account:deactivated", () => {
      signOut();
      navigate("/login", { replace: true });
    });
    socket.on("session:revoked", () => {
      signOut();
      navigate("/login", { replace: true });
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [navigate, session.token, signIn, signOut]);

  useEffect(() => {
    if (assistantOpen && assistantTranscriptRef.current) {
      assistantTranscriptRef.current.scrollTop = assistantTranscriptRef.current.scrollHeight;
    }
  }, [assistantMessages, assistantOpen]);

  const completedCount = useMemo(
    () => tasks.filter((task) => task.status === "Completed").length,
    [tasks]
  );
  const pendingCount = tasks.length - completedCount;

  const logout = () => {
    signOut();
    navigate("/", { replace: true });
  };

  const closeDialog = () => {
    setDialog("");
    setEmployeeForm(blankEmployee);
    setEditingUser(null);
    setUserForm(null);
    setTaskForm(blankTask);
    setTaskFile(null);
    setError("");
  };

  const openEditUser = (user) => {
    setEditingUser(user);
    setUserForm({
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: String(user.isActive),
      password: ""
    });
    setError("");
    setDialog("edit-user");
  };

  const uploadProfileImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setProfileUploading(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.append("image", file);
      const data = await apiRequest("/api/auth/profile-image", {
        method: "PUT",
        token: session.token,
        body
      });
      signIn({
        ...session,
        user: { ...session.user, profileImage: data.profileImage }
      });
      setNotice(data.warning || "Profile photo updated.");
    } catch (requestError) {
      setError(requestError.message || "Unable to upload this profile photo.");
    } finally {
      setProfileUploading(false);
      event.target.value = "";
    }
  };

  const createEmployee = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest("/api/employees", {
        method: "POST",
        token: session.token,
        body: JSON.stringify(employeeForm)
      });
      setEmployees((current) => [data.employee, ...current]);
      setNotice(`${data.employee.name} was added. ${data.message || ""}`);
      closeDialog();
    } catch (requestError) {
      setError(requestError.message || "Unable to add this user.");
    } finally {
      setSaving(false);
    }
  };

  const claimEmployee = async (employee) => {
    const employeeId = employee._id || employee.id;
    setClaimingUserId(employeeId);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest(`/api/employees/${employeeId}/claim`, {
        method: "PATCH",
        token: session.token
      });
      setEmployees((current) => [data.employee, ...current]);
      setUnassignedEmployees((current) => current.filter(
        (user) => (user._id || user.id) !== employeeId
      ));
      setNotice(`${data.employee.name} was added to your team.`);
    } catch (requestError) {
      setError(requestError.message || "Unable to add this user to your team.");
    } finally {
      setClaimingUserId("");
    }
  };

  const updateUser = async (event) => {
    event.preventDefault();
    if (!editingUser || !userForm) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const body = {
        name: userForm.name,
        email: userForm.email,
        role: userForm.role,
        isActive: userForm.isActive === "true"
      };
      if (userForm.password) body.password = userForm.password;
      const data = await apiRequest(`/api/employees/${editingUser._id || editingUser.id}`, {
        method: "PATCH",
        token: session.token,
        body: JSON.stringify(body)
      });
      setEmployees((current) => current.map((user) => (
        (user._id || user.id) === (data.user._id || data.user.id) ? data.user : user
      )));
      setNotice(`${data.user.name}'s account details were updated.`);
      closeDialog();
    } catch (requestError) {
      setError(requestError.message || "Unable to update this user.");
    } finally {
      setSaving(false);
    }
  };

  const sendAnnouncement = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest("/api/announcements", {
        method: "POST",
        token: session.token,
        body: JSON.stringify({ message: announcementMessage })
      });
      setAnnouncements((current) => addAnnouncement(current, data.announcement));
      setAnnouncementMessage("");
      setNotice("Announcement sent to all users.");
    } catch (requestError) {
      setError(requestError.message || "Unable to send this announcement.");
    } finally {
      setSaving(false);
    }
  };

  const createTask = async (event) => {
    event.preventDefault();
    if (!taskForm.assignedTo.length) {
      setError("Select at least one active user to assign this task.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      Object.entries(taskForm).forEach(([key, value]) => {
        if (key === "assignedTo" && Array.isArray(value)) {
          value.forEach((id) => body.append("assignedTo", id));
        } else {
          body.append(key, String(value));
        }
      });
      if (taskFile) body.append("attachment", taskFile);
      const data = await apiRequest("/api/tasks", {
        method: "POST",
        token: session.token,
        body
      });
      setTasks((current) => [data.task, ...current]);
      setNotice(data.task.attachment?.storage === "local"
        ? "Task created and assigned. Its attachment is stored locally because Cloudinary is not configured."
        : "Task created and assigned.");
      closeDialog();
    } catch (requestError) {
      setError(requestError.message || "Unable to create this task.");
    } finally {
      setSaving(false);
    }
  };

  const downloadTaskAttachment = async (task) => {
    setError("");
    try {
      await apiDownload(task.attachment.url, {
        token: session.token,
        filename: task.attachment.originalName
      });
    } catch (requestError) {
      setError(requestError.message || "Unable to download this attachment.");
    }
  };

  const generateDraft = async () => {
    const goal = taskForm.title.trim() || taskForm.description.trim();
    if (!goal) {
      setError("Enter a task goal or description for Gemini to work from.");
      return;
    }

    setGeneratingDraft(true);
    setError("");
    try {
      const data = await apiRequest("/api/ai/task-draft", {
        method: "POST",
        token: session.token,
        body: JSON.stringify({
          goal,
          context: taskForm.description
        })
      });
      setTaskForm((current) => ({
        ...current,
        title: data.draft.title,
        description: data.draft.description,
        aiGenerated: true
      }));
      setAiProvider(data.provider);
      setNotice(data.provider === "gemini"
        ? "Gemini drafted a task. Review it before creating."
        : "Gemini is not configured. A quick local draft was prepared from your input.");
    } catch (requestError) {
      setError(requestError.message || "Unable to generate a task draft.");
    } finally {
      setGeneratingDraft(false);
    }
  };

  const submitAssistantText = async (rawMessage) => {
    const message = rawMessage.trim();
    if (!message || assistantSending) return;

    const history = assistantMessages.slice(-10);
    setAssistantMessages((current) => [...current, { role: "user", content: message }]);
    setAssistantInput("");
    setAssistantSending(true);
    try {
      const data = await apiRequest("/api/ai/chat", {
        method: "POST",
        token: session.token,
        body: JSON.stringify({ message, history })
      });
      setAiProvider(data.provider);
      setAssistantMessages((current) => [
        ...current,
        { role: "assistant", content: data.reply }
      ]);
    } catch (requestError) {
      setAssistantMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: requestError.message || "I couldn't reach the assistant. Please try again."
        }
      ]);
    } finally {
      setAssistantSending(false);
    }
  };

  const sendAssistantMessage = async (event) => {
    event.preventDefault();
    await submitAssistantText(assistantInput);
  };

  const changeStatus = async (task, status) => {
    setError("");
    setNotice("");
    try {
      const data = await apiRequest(`/api/tasks/${task._id}/status`, {
        method: "PATCH",
        token: session.token,
        body: JSON.stringify({ status })
      });
      setTasks((current) => current.map((item) => item._id === task._id ? data.task : item));
      setNotice("Task status updated.");
    } catch (requestError) {
      setError(requestError.message || "Unable to update this task.");
    }
  };

  const deleteTask = async (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/tasks/${task._id}`, {
        method: "DELETE",
        token: session.token
      });
      setTasks((current) => current.filter((item) => item._id !== task._id));
      setNotice("Task deleted.");
    } catch (requestError) {
      setError(requestError.message || "Unable to delete this task.");
    }
  };

  const sections = [
    "Overview",
    "Tasks",
    ...(isManager ? ["Users"] : []),
    "Announcements"
  ];
  const pageTasks = section === "Overview" ? tasks.slice(0, 5) : tasks;
  const assignableUsers = employees.filter((user) => (
    user.role === "employee" && user.isActive
  ));
  const firstName = session.user.name.split(" ")[0];

  return (
    <div className="dashboard-page">
      <aside className="dashboard-sidebar">
        <a href="/" className="dashboard-brand">
          <span className="dashboard-logo">P</span>
          <span>Pulsework <strong>AI</strong></span>
        </a>
        <p className="sidebar-label">WORKSPACE</p>
        <nav className="sidebar-nav" aria-label="Workspace sections">
          {sections.map((item) => (
            <button
              type="button"
              key={item}
              className={section === item ? "active" : ""}
              onClick={() => setSection(item)}
            >
              <span>
                {item === "Overview" ? "⌂" : item === "Tasks" ? "▤" : item === "Users" ? "♧" : "✉"}
              </span>
              {item}
              {item === "Tasks" && <small>{pendingCount}</small>}
            </button>
          ))}
        </nav>
        <div className="sidebar-account">
          <div className="dashboard-user">
            <label className="dashboard-avatar-upload" htmlFor="profile-image-upload">
              <ProfileAvatar
                profileImage={session.user.profileImage}
                token={session.token}
                name={session.user.name}
              />
              <input
                id="profile-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={uploadProfileImage}
                disabled={profileUploading}
              />
              <span className="profile-upload-label">{profileUploading ? "Uploading..." : "Edit photo"}</span>
            </label>
            <span><strong>{session.user.name}</strong><small>{isManager ? "Admin" : "User"}</small></span>
          </div>
          <button className="logout-button" onClick={logout} type="button">Sign out</button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <span className="dashboard-greeting">PULSEWORK AI / {section.toUpperCase()}</span>
            <h1>{section === "Overview" ? "Dashboard" : section}</h1>
          </div>
          {isManager && (
            <div className="dashboard-actions">
              <button type="button" className="outline-button" onClick={() => setDialog("employee")}>+ Add user</button>
              <button type="button" className="gold-button" onClick={() => setDialog("task")}>+ Add task</button>
            </div>
          )}
        </header>

        {error && <div className="dashboard-message error" role="alert">{error}</div>}
        {notice && <div className="dashboard-message success" role="status">{notice}</div>}

        {loading ? (
          <p className="dashboard-loading" role="status">Loading workspace...</p>
        ) : section === "Users" && isManager ? (
          <section className="content-card employee-panel">
            <div className="panel-title">
              <div><span className="dashboard-greeting">ACCOUNT MANAGEMENT</span><h2>Users</h2></div>
              <button type="button" className="gold-button" onClick={() => setDialog("employee")}>+ Add user</button>
            </div>
            {unassignedEmployees.length > 0 && (
              <div className="unassigned-user-list">
                <h3>Unassigned existing Users</h3>
                <p>These accounts are not linked to an Admin yet. Add one to your team before assigning tasks.</p>
                <div className="table-wrap">
                  <table className="team-table">
                    <thead><tr><th>Name</th><th>Email</th><th>Joined</th><th /></tr></thead>
                    <tbody>
                      {unassignedEmployees.map((user) => {
                        const userId = user._id || user.id;
                        return (
                          <tr key={userId}>
                            <td><strong>{user.name}</strong></td>
                            <td>{user.email}</td>
                            <td>{formatDate(user.createdAt)}</td>
                            <td>
                              <button
                                type="button"
                                className="outline-button user-edit-button"
                                onClick={() => claimEmployee(user)}
                                disabled={Boolean(claimingUserId)}
                              >
                                {claimingUserId === userId ? "Adding..." : "Add to my team"}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {employees.length === 0 ? (
              <EmptyState title="No users yet" detail="Add a user to assign tasks and manage account details." />
            ) : (
              <div className="table-wrap">
                <table className="team-table">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th /></tr></thead>
                  <tbody>
                    {employees.map((user) => (
                      <tr key={user._id || user.id}>
                        <td><strong>{user.name}</strong></td>
                        <td>{user.email}</td>
                        <td>{user.role === "manager" ? "Admin" : "User"}</td>
                        <td>{user.isActive ? "Active" : "Inactive"}</td>
                        <td>{formatDate(user.createdAt)}</td>
                        <td><button type="button" className="outline-button user-edit-button" onClick={() => openEditUser(user)}>Edit</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : section === "Announcements" ? (
          <section className="content-card announcements-panel">
            <div className="panel-title">
              <div>
                <span className="dashboard-greeting">TEAM-WIDE UPDATES</span>
                <h2>Announcements</h2>
              </div>
              <span
                className={`realtime-status ${socketConnected ? "connected" : ""}`}
                title={socketError || undefined}
              >
                {socketConnected ? "Live" : socketError ? "Offline" : "Connecting"}
              </span>
            </div>
            {isManager && (
              <form className="announcement-composer" onSubmit={sendAnnouncement}>
                <label htmlFor="announcement-message">Message for all users</label>
                <textarea
                  id="announcement-message"
                  rows="4"
                  maxLength={1000}
                  value={announcementMessage}
                  onChange={(event) => setAnnouncementMessage(event.target.value)}
                  placeholder="Share an update with your team..."
                  required
                />
                <div className="announcement-compose-footer">
                  <small>{announcementMessage.length}/1000</small>
                  <button type="submit" className="gold-button" disabled={saving || !announcementMessage.trim()}>
                    {saving ? "Sending..." : "Send to all users"}
                  </button>
                </div>
              </form>
            )}
            {announcements.length === 0 ? (
              <EmptyState title="No announcements yet" detail="Admin messages for your team will appear here." />
            ) : (
              <div className="announcement-list">
                {announcements.map((announcement) => (
                  <article className="announcement-item" key={announcement._id || announcement.id}>
                    <div className="announcement-item-heading">
                      <strong>{announcement.senderName || "Admin"}</strong>
                      <time dateTime={announcement.createdAt}>
                        {new Date(announcement.createdAt).toLocaleString()}
                      </time>
                    </div>
                    <p>{announcement.message}</p>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
            {section === "Overview" && (
              <>
                <section className="welcome-section">
                  <span>YOUR WORKSPACE, IN FOCUS</span>
                  <h2>Good to see you, {firstName}.</h2>
                  <p>{isManager ? "Keep your people aligned and your projects moving." : "Here are the tasks assigned to you."}</p>
                </section>
                <section className="dashboard-stats" aria-label="Workspace metrics">
                  <Metric label="Total tasks" value={tasks.length} detail="In this workspace" />
                  <Metric label="In progress" value={tasks.filter((task) => task.status === "In Progress").length} detail="Currently active" />
                  <Metric label="Completed" value={completedCount} detail="Successfully completed" />
                  <Metric label={isManager ? "Users" : "Pending"} value={isManager ? employees.filter((user) => user.isActive).length : pendingCount} detail={isManager ? "Active accounts" : "Still to do"} />
                </section>
                {!isManager && (
                  <section className="content-card account-details-card">
                    <div className="panel-title">
                      <div><span className="dashboard-greeting">READ-ONLY PROFILE</span><h2>Your account details</h2></div>
                    </div>
                    <dl className="account-details">
                      <div><dt>Name</dt><dd>{session.user.name}</dd></div>
                      <div><dt>Email</dt><dd>{session.user.email}</dd></div>
                      <div><dt>Role</dt><dd>User</dd></div>
                    </dl>
                    <p className="field-note">Your Admin manages these details. Updates appear here automatically.</p>
                  </section>
                )}
              </>
            )}
            <section className="content-card task-panel">
              <div className="panel-title">
                <div><span className="dashboard-greeting">KEEP THINGS MOVING</span><h2>{section === "Overview" ? "Recent tasks" : "All tasks"}</h2></div>
                <span className="count-label">{pageTasks.length} {pageTasks.length === 1 ? "task" : "tasks"}</span>
              </div>
              {pageTasks.length === 0 ? (
                <EmptyState title="No tasks yet" detail={isManager ? "Add users and create your first task." : "Your Admin has not assigned any tasks yet."} />
              ) : (
                <div className="task-list">
                  {pageTasks.map((task) => (
                    <article className="task-item" key={task._id}>
                      <div className={`priority-mark ${String(task.priority).toLowerCase()}`} />
                      <div className="task-details">
                        <div className="task-title-row">
                          <h3>{task.title}</h3>
                          <span className={`task-status ${task.status.toLowerCase().replaceAll(" ", "-")}`}>{task.status}</span>
                        </div>
                        {task.description && <p>{task.description}</p>}
                        {task.attachment?.url && (
                          task.attachment.storage === "local"
                            ? (
                              <button
                                type="button"
                                className="task-attachment"
                                onClick={() => downloadTaskAttachment(task)}
                              >
                                Download attachment: {task.attachment.originalName || "Open file"}
                              </button>
                            )
                            : (
                              <a
                                className="task-attachment"
                                href={task.attachment.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Attachment: {task.attachment.originalName || "Open file"}
                              </a>
                            )
                        )}
                        <div className="task-meta">
                          <span className="task-assignees">
                            {getTaskAssigneeList(task).length
                              ? getTaskAssigneeList(task).map((name, idx) => (
                                <span className="assignee-chip" key={`${task._id}-assignee-${idx}`}>{name}</span>
                              ))
                              : "Assigned to you"}
                          </span>
                          <span>Due {formatDate(task.dueDate)}</span>
                          <span>{task.priority} priority</span>
                        </div>
                      </div>
                      <div className="task-actions">
                        <label className="visually-hidden" htmlFor={`status-${task._id}`}>Update status for {task.title}</label>
                        <select id={`status-${task._id}`} value={task.status} onChange={(event) => changeStatus(task, event.target.value)}>
                          <option>Pending</option><option>In Progress</option><option>Completed</option>
                        </select>
                        {isManager && <button type="button" className="remove-button" onClick={() => deleteTask(task)}>Delete</button>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        <section className="content-card dashboard-assistant-card" aria-label="Pulsework AI Assistant">
          <div className="assistant-card-header">
            <div>
              <span className="dashboard-greeting">WORKSPACE COPILOT</span>
              <h2 id="assistant-heading">Pulsework AI Assistant</h2>
              <small className="field-note">
                {aiProvider === "gemini"
                  ? "Connected to Gemini AI — ask anything about your workspace or tasks."
                  : "Smart workspace assistant — ask for task summaries, deadlines, priorities, or help."}
              </small>
            </div>
            <button
              type="button"
              className="outline-button assistant-collapse-btn"
              aria-expanded={assistantOpen}
              onClick={() => setAssistantOpen((open) => !open)}
            >
              {assistantOpen ? "Minimize AI" : "Open AI Assistant"}
            </button>
          </div>

          {assistantOpen && (
            <div className="assistant-body">
              <div className="assistant-quick-prompts" aria-label="Suggested prompts">
                {assistantQuickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="assistant-prompt-chip"
                    disabled={assistantSending}
                    onClick={() => submitAssistantText(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <div className="assistant-transcript" ref={assistantTranscriptRef} aria-live="polite">
                {assistantMessages.map((item, index) => (
                  <p className={`assistant-message ${item.role}`} key={`${item.role}-${index}`}>
                    {item.content}
                  </p>
                ))}
                {assistantSending && <p className="assistant-typing">Assistant is thinking...</p>}
              </div>
              <form className="assistant-form" onSubmit={sendAssistantMessage}>
                <label className="visually-hidden" htmlFor="assistant-message">Message the assistant</label>
                <textarea
                  id="assistant-message"
                  rows="2"
                  maxLength={1200}
                  value={assistantInput}
                  onChange={(event) => setAssistantInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      if (assistantInput.trim() && !assistantSending) {
                        submitAssistantText(assistantInput);
                      }
                    }
                  }}
                  placeholder="Ask Pulsework AI about your tasks, deadlines, priorities, or workflow..."
                  required
                />
                <button type="submit" className="gold-button" disabled={assistantSending || !assistantInput.trim()}>
                  {assistantSending ? "Sending..." : "Send"}
                </button>
              </form>
            </div>
          )}
        </section>

        <footer className="dashboard-footer">© 2026 Pulsework AI. All rights reserved.</footer>
      </main>

      {dialog && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}>
          <section className="workspace-modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading">
            <div className="modal-heading">
              <h2 id="modal-heading">
                {dialog === "employee" ? "Add a user" : dialog === "edit-user" ? "Edit user" : "Create a task"}
              </h2>
              <button type="button" onClick={closeDialog} aria-label="Close dialog">×</button>
            </div>
            {dialog === "employee" ? (
              <form onSubmit={createEmployee}>
                <p className="modal-description">Create an account for a new user.</p>
                <FormField label="Full name" name="name" value={employeeForm.name} onChange={(event) => setEmployeeForm({ ...employeeForm, name: event.target.value })} required />
                <FormField label="Email address" name="email" type="email" value={employeeForm.email} onChange={(event) => setEmployeeForm({ ...employeeForm, email: event.target.value })} required />
                <FormField label="Temporary password (8+ characters)" name="password" type="password" minLength={8} value={employeeForm.password} onChange={(event) => setEmployeeForm({ ...employeeForm, password: event.target.value })} required />
                {error && <p className="auth-message" role="alert">{error}</p>}
                <ModalActions onCancel={closeDialog} saving={saving} submitLabel="Add user" />
              </form>
            ) : dialog === "edit-user" && userForm ? (
              <form onSubmit={updateUser}>
                <p className="modal-description">Update this user&apos;s account. Leave the password blank to keep it unchanged.</p>
                <FormField label="Full name" name="edit-name" value={userForm.name} onChange={(event) => setUserForm({ ...userForm, name: event.target.value })} required />
                <FormField label="Email address" name="edit-email" type="email" value={userForm.email} onChange={(event) => setUserForm({ ...userForm, email: event.target.value })} required />
                <div className="modal-form-row">
                  <div className="register-field">
                    <label htmlFor="edit-user-role">Role</label>
                    <select id="edit-user-role" value={userForm.role} onChange={(event) => setUserForm({ ...userForm, role: event.target.value })}>
                      <option value="employee">User</option>
                      <option value="manager">Admin</option>
                    </select>
                  </div>
                  <div className="register-field">
                    <label htmlFor="edit-user-status">Account status</label>
                    <select id="edit-user-status" value={userForm.isActive} onChange={(event) => setUserForm({ ...userForm, isActive: event.target.value })}>
                      <option value="true">Active</option>
                      <option value="false">Inactive</option>
                    </select>
                  </div>
                </div>
                <FormField label="Reset password (optional)" name="edit-password" type="password" minLength={8} value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} />
                {error && <p className="auth-message" role="alert">{error}</p>}
                <ModalActions onCancel={closeDialog} saving={saving} submitLabel="Save changes" />
              </form>
            ) : (
              <form onSubmit={createTask}>
                <p className="modal-description">Set a clear goal, owner and due date.</p>
                <FormField label="Task title" name="title" value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} required />
                <div className="register-field">
                  <label htmlFor="task-description">Description</label>
                  <textarea id="task-description" rows="3" value={taskForm.description} onChange={(event) => setTaskForm({ ...taskForm, description: event.target.value })} />
                  <button type="button" className="ai-draft-button" onClick={generateDraft} disabled={generatingDraft}>
                    {generatingDraft
                      ? aiProvider === "gemini" ? "Drafting with Gemini..." : "Preparing a draft..."
                      : aiProvider === "gemini" ? "Draft with Gemini" : "Create quick draft"}
                  </button>
                  <small className="field-note">
                    {aiProvider === "gemini"
                      ? "Gemini is connected. Review its draft before creating the task."
                      : "Gemini is not configured; a local draft is available. Add GEMINI_API_KEY to enable Gemini."}
                  </small>
                </div>
                <div className="register-field">
                  <label htmlFor="task-attachment">Attachment (JPG, PNG, WEBP or PDF, up to 5 MB)</label>
                  <small className="field-note">
                    {cloudinaryConfigured
                      ? "Cloudinary is ready for cloud storage."
                      : "Cloudinary credentials are missing; secure local storage is active for this server."}
                  </small>
                  <input
                    id="task-attachment"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(event) => setTaskFile(event.target.files?.[0] || null)}
                  />
                </div>
                <div className="register-field">
                  <div className="assignee-picker-header">
                    <label>Assign to Users ({taskForm.assignedTo.length} selected)</label>
                    {assignableUsers.length > 0 && (
                      <div className="assignee-picker-actions">
                        <button
                          type="button"
                          className="assignee-action-link"
                          onClick={() => setTaskForm((current) => ({
                            ...current,
                            assignedTo: assignableUsers.map((u) => u._id || u.id)
                          }))}
                        >
                          Select all
                        </button>
                        <button
                          type="button"
                          className="assignee-action-link"
                          onClick={() => setTaskForm((current) => ({
                            ...current,
                            assignedTo: []
                          }))}
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  {assignableUsers.length === 0 ? (
                    <small className="field-note">Add an active user before creating a task.</small>
                  ) : (
                    <div className="assignee-picker-list" role="group" aria-label="Assign to one or more users">
                      {assignableUsers.map((employee) => {
                        const employeeId = employee._id || employee.id;
                        const checked = taskForm.assignedTo.includes(employeeId);
                        return (
                          <label
                            key={employeeId}
                            className={`assignee-option ${checked ? "selected" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => setTaskForm((current) => ({
                                ...current,
                                assignedTo: toggleAssigneeId(current.assignedTo, employeeId)
                              }))}
                            />
                            <span className="assignee-option-info">
                              <strong>{employee.name}</strong>
                              <small>{employee.email}</small>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                  <small className="field-note">
                    Click to select one or multiple users for this task.
                  </small>
                </div>
                <div className="modal-form-row">
                  <div className="register-field">
                    <label htmlFor="task-priority">Priority</label>
                    <select id="task-priority" value={taskForm.priority} onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value })}>
                      <option>Low</option><option>Medium</option><option>High</option>
                    </select>
                  </div>
                  <FormField label="Due date" name="dueDate" type="date" value={taskForm.dueDate} onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })} required />
                </div>
                {error && <p className="auth-message" role="alert">{error}</p>}
                <ModalActions onCancel={closeDialog} saving={saving} submitLabel="Create task" disabled={assignableUsers.length === 0} />
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function ProfileAvatar({ profileImage, token, name }) {
  const [localImage, setLocalImage] = useState(null);
  const isLocalImage = profileImage?.startsWith("/api/auth/profile-image/");

  useEffect(() => {
    if (!isLocalImage) return undefined;

    let active = true;
    let objectUrl = "";
    fetch(`${API_BASE_URL}${profileImage}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Profile photo request failed (${response.status}).`);
        return response.blob();
      })
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setLocalImage({ source: profileImage, url: objectUrl });
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((error) => console.error("Profile photo could not be loaded:", error));

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isLocalImage, profileImage, token]);

  const imageSource = isLocalImage
    ? localImage?.source === profileImage ? localImage.url : ""
    : profileImage;
  return imageSource
    ? <img className="profile-avatar" src={imageSource} alt="" />
    : <span className="profile-avatar">{name.charAt(0).toUpperCase()}</span>;
}

function Metric({ label, value, detail }) {
  return <article className="stat-card"><span>{label}</span><strong>{value}</strong><p>{detail}</p></article>;
}

function EmptyState({ title, detail }) {
  return <div className="empty-state"><span className="empty-icon">✦</span><h3>{title}</h3><p>{detail}</p></div>;
}

function FormField({ label, name, type = "text", value, onChange, required, minLength }) {
  return (
    <div className="register-field">
      <label htmlFor={`field-${name}`}>{label}</label>
      <input id={`field-${name}`} name={name} type={type} value={value} onChange={onChange} required={required} minLength={minLength} />
    </div>
  );
}

function ModalActions({ onCancel, saving, submitLabel, disabled = false }) {
  return (
    <div className="modal-actions">
      <button type="button" className="outline-button" onClick={onCancel}>Cancel</button>
      <button type="submit" className="gold-button" disabled={saving || disabled}>
        {saving ? "Saving..." : submitLabel}
      </button>
    </div>
  );
}

export default Dashboard;

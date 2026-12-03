"use client";

import { T, useT } from "@/i18n/I18nProvider";
import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import {
  MoreVertical, RotateCcw, ArrowRightLeft, Lock, Eye, EyeOff, Check, ChevronDown, Search, X, Trash2,
} from "lucide-react";
import { Toggle } from "@/components/ui/Toggle";
import { SuccessModal } from "@/components/ui/SuccessModal";
import { Modal } from "@/components/ui/Modal";
import { PasswordStrengthBar, isPasswordValid } from "@/components/ui/PasswordStrengthBar";
import { DataTable, type ColumnDef } from "@/components/layout/DataTableContainer";
import usersService, { type SpocUser } from "@/services/users.service";
import authService, { type LoginResponse } from "@/services/auth.service";
import { dateLocale } from "@/i18n/dateLocale";

const LIMIT = 10;

const ROLE_OPTIONS = ["Admin", "Operations", "Finance"] as const;

export default function UsersPage() {
  const { t: tr } = useT();
  // Read browser cookies after hydration so the initial markup matches the server.
  const [currentUser, setCurrentUser] = useState<LoginResponse["spoc_user"] | null>(null);
  const isOwner = currentUser?.is_account_owner === true;

  useEffect(() => {
    setCurrentUser(authService.getStoredUser());
  }, []);

  const [users, setUsers] = useState<SpocUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(LIMIT);
  const [loading, setLoading] = useState(true);

  // Create user form
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [role, setRole] = useState<string>("Admin");
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState(false);

  // Action popup & Modals
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
  const [changePasswordUser, setChangePasswordUser] = useState<SpocUser | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [selectedNewOwnerId, setSelectedNewOwnerId] = useState("");
  const [selectedNewOwnerName, setSelectedNewOwnerName] = useState("");
  const [transferDropdownOpen, setTransferDropdownOpen] = useState(false);
  const [transferSearchQuery, setTransferSearchQuery] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [passwordSuccessModalOpen, setPasswordSuccessModalOpen] = useState(false);
  const [transferSuccessModalOpen, setTransferSuccessModalOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [toggleError, setToggleError] = useState("");
  const [pendingStatusUser, setPendingStatusUser] = useState<SpocUser | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [pendingDeleteUser, setPendingDeleteUser] = useState<SpocUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const roleDropdownRef = useRef<HTMLDivElement>(null);
  const transferDropdownRef = useRef<HTMLDivElement>(null);

  const fetchUsers = useCallback(() => {
    setLoading(true);
    usersService.list(page, limit)
      .then((res) => {
        setUsers(res.data ?? []);
        setTotal(res.total ?? (res.data?.length || 0));
      })
      .catch(() => {
        setUsers([]);
        setTotal(0);
      })
      .finally(() => setLoading(false));
  }, [page, limit]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  // Click outside listener for all dropdowns
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setActiveMenuId(null);
      }
      if (roleDropdownRef.current && !roleDropdownRef.current.contains(e.target as Node)) {
        setRoleDropdownOpen(false);
      }
      if (transferDropdownRef.current && !transferDropdownRef.current.contains(e.target as Node)) {
        setTransferDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Close action menu on scroll
  useEffect(() => {
    const handleScroll = () => { if (activeMenuId) setActiveMenuId(null); };
    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, [activeMenuId]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleCreateUser = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!fullName.trim() || !email.trim()) {
      setCreateError(tr("Please provide full name and email address."));
      return;
    }
    if (!/^[\p{L}]+(?:[ '-][\p{L}]+)+$/u.test(fullName.trim())) {
      setCreateError(tr("Enter a valid full name using letters (first and last name)."));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setCreateError(tr("Enter a valid email address."));
      return;
    }
    if (!isPasswordValid(password)) {
      setCreateError(tr("Password must be 8+ characters with uppercase, lowercase, number, and special character."));
      return;
    }
    setCreateError("");
    setCreating(true);
    try {
      const newUser = await usersService.create({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        role,
      });
      setUsers((prev) => [newUser, ...prev]);
      setTotal((t) => t + 1);
      setFullName("");
      setEmail("");
      setPassword("");
      setRole("Admin");
      setCreateSuccess(true);
      setTimeout(() => setCreateSuccess(false), 2500);
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setCreateError(typeof msg === "string" ? msg : "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async () => {
    if (!pendingStatusUser || statusUpdating) return;
    setStatusUpdating(true);
    try {
      const updated = await usersService.toggleStatus(pendingStatusUser.id);
      setUsers((prev) => prev.map((u) => (u.id === pendingStatusUser.id ? updated : u)));
      setPendingStatusUser(null);
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to update user status.";
      setToggleError(msg);
      setPendingStatusUser(null);
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!pendingDeleteUser || deleting) return;
    setDeleting(true);
    try {
      await usersService.remove(pendingDeleteUser.id);
      setPendingDeleteUser(null);
      // Removing the only row of the last page would leave it empty.
      if (users.length === 1 && page > 1) setPage(page - 1);
      else fetchUsers();
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setToggleError(typeof msg === "string" ? tr(msg) : tr("Failed to delete user."));
      setPendingDeleteUser(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changePasswordUser) return;
    if (!isPasswordValid(newPassword)) {
      setActionError(tr("New password must be 8+ characters with uppercase, lowercase, number, and special character."));
      return;
    }
    if (newPassword !== confirmPassword) {
      setActionError(tr("Passwords do not match."));
      return;
    }
    setActionLoading(true);
    setActionError("");
    try {
      await usersService.changePassword(changePasswordUser.id, newPassword);
      setChangePasswordUser(null);
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccessModalOpen(true);
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setActionError(typeof msg === "string" ? msg : "Failed to update password.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleTransferOwnership = async () => {
    if (!selectedNewOwnerId || !currentUser?.id) return;
    setActionLoading(true);
    setActionError("");
    try {
      // fromId = current owner's spoc id; toId = new owner
      await usersService.transfer(currentUser.id, selectedNewOwnerId);
      setTransferOpen(false);
      setTransferSuccessModalOpen(true);
      fetchUsers();
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setActionError(typeof msg === "string" ? msg : "Failed to transfer ownership.");
    } finally {
      setActionLoading(false);
    }
  };

  // ── Formatting helpers ─────────────────────────────────────────────────────

  const formatDate = (d?: string) => {
    if (!d) return "—";
    try {
      const dt = new Date(d);
      if (isNaN(dt.getTime())) return "—";
      return dt.toLocaleDateString(dateLocale(), { month: "short", day: "2-digit", year: "numeric" });
    } catch { return "—"; }
  };

  const formatLastLogin = (d?: string) => {
    if (!d) return tr("Never");
    try {
      const diffMs = Date.now() - new Date(d).getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      if (diffHours < 1) return tr("Just now");
      if (diffHours < 24) return tr("{n}h ago", { n: diffHours });
      if (diffHours < 48) return tr("Yesterday");
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 14) return tr("{n} days ago", { n: diffDays });
      return tr("{n}w ago", { n: Math.floor(diffDays / 7) });
    } catch { return "—"; }
  };

  // Transfer candidates = all users except the current logged-in owner
  const candidateUsers = useMemo(() =>
    users.filter((u) => u.id !== currentUser?.id),
    [users, currentUser?.id]
  );

  const filteredCandidates = useMemo(() => {
    if (!transferSearchQuery.trim()) return candidateUsers;
    const q = transferSearchQuery.toLowerCase();
    return candidateUsers.filter(
      (c) => c.full_name.toLowerCase().includes(q) || (c.role || "").toLowerCase().includes(q)
    );
  }, [candidateUsers, transferSearchQuery]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  // ── Table columns ──────────────────────────────────────────────────────────

  const tableColumns = useMemo<ColumnDef<SpocUser>[]>(() => [
    {
      header: "USER NAME",
      cell: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-900 text-[13px] font-inter">{row.full_name}</span>
          {row.is_account_owner && (
            <span className="px-2 py-0.5 rounded-full bg-[#005C66]/10 text-[#005C66] text-[10px] font-bold uppercase tracking-wide">
              <T>Owner</T></span>
          )}
        </div>
      ),
    },
    {
      header: "EMAIL ADDRESS",
      cell: (row) => <span className="text-gray-600 text-[13px] font-inter">{row.email}</span>,
    },
    {
      header: "JOINED",
      cell: (row) => <span className="text-gray-600 text-[13px] font-inter">{formatDate(row.created_at)}</span>,
    },
    {
      header: "ROLE",
      cell: (row) => <span className="font-bold text-gray-900 text-[13px] font-inter">{tr(row.role)}</span>,
    },
    {
      header: "STATUS",
      cell: (row) => (
        <Toggle
          checked={row.status === "active"}
          disabled={!isOwner || row.is_account_owner || row.id === currentUser?.id}
          onChange={() => setPendingStatusUser(row)}
          label={row.status === "active" ? tr("Active") : tr("Inactive")}
        />
      ),
    },
    {
      header: "LAST LOGIN",
      cell: (row) => <span className="text-gray-600 text-[13px] font-inter">{formatLastLogin(row.last_login)}</span>,
    },
    {
      header: "ACTION",
      className: "text-center",
      cell: (row) => {
        // Only the account owner can perform actions; also can't act on themselves here
        const isDisabled = !isOwner || row.is_account_owner;
        return (
          <div className="flex justify-center">
            <button
              type="button"
              disabled={isDisabled}
              onClick={(e) => {
                if (isDisabled) return;
                e.stopPropagation();
                if (activeMenuId === row.id) {
                  setActiveMenuId(null);
                } else {
                  const rect = e.currentTarget.getBoundingClientRect();
                  setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
                  setActiveMenuId(row.id);
                }
              }}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                isDisabled 
                  ? "text-gray-300 cursor-not-allowed" 
                  : "hover:bg-gray-100 text-gray-500 hover:text-gray-900 cursor-pointer"
              }`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ], [activeMenuId, isOwner, currentUser?.id]);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 pb-10">

      {/* Create New User — only owners can create */}
      {isOwner && (
        <div className="bg-white rounded-[32px] p-6 sm:p-8 lg:p-9 border border-gray-100 shadow-[0_4px_24px_rgba(0,0,0,0.02)] space-y-6 relative z-20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-[18px] sm:text-[20px] font-bold font-poppins text-gray-900">
                <T>Create New User</T></h2>
              <p className="text-[12px] sm:text-[13px] text-gray-500 font-inter mt-0.5">
                <T>Assign roles and grant access to team members. New users are never account owners.</T></p>
            </div>
            <div className="flex items-center gap-3">
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setTransferOpen(true);
                    setSelectedNewOwnerId("");
                    setSelectedNewOwnerName("");
                    setTransferSearchQuery("");
                    setActionError("");
                  }}
                  className="h-[44px] px-6 rounded-full border border-gray-200 text-gray-700 hover:bg-gray-50 text-[13px] font-medium transition-colors flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <T>Transfer Ownership</T></button>
              )}
              <button
                type="button"
                onClick={() => handleCreateUser()}
                disabled={creating}
                className="h-[44px] px-8 rounded-full bg-[#005C66] text-white hover:bg-[#004d55] text-[13px] font-medium transition-colors shadow-xs flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
              >
                <T>{creating ? "Creating..." : createSuccess ? "User Created!" : "Create User"}</T>
              </button>
            </div>
          </div>

          <form onSubmit={handleCreateUser} autoComplete="off" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* FULL NAME */}
            <div>
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-2 font-inter">
                <T>FULL NAME</T></label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={tr("Enter Full Name")}
                className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full px-6 text-[13px] sm:text-[14px] text-gray-800 placeholder:text-gray-400 border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs font-inter"
              />
            </div>

            {/* EMAIL ADDRESS */}
            <div>
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-2 font-inter">
                <T>EMAIL ADDRESS</T></label>
              <input
                type="email"
                name="create-user-email"
                autoComplete="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tr("Enter Email Address")}
                className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full px-6 text-[13px] sm:text-[14px] text-gray-800 placeholder:text-gray-400 border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs font-inter"
              />
            </div>

            {/* PASSWORD */}
            <div>
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-2 font-inter">
                <T>PASSWORD</T></label>
              <div className="relative">
                <input
                  type={showCreatePassword ? "text" : "password"}
                  name="create-user-password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tr("Set a password")}
                  className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full px-6 pr-12 text-[13px] sm:text-[14px] text-gray-800 placeholder:text-gray-400 border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs font-inter"
                />
                <div
                  className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer transition-colors"
                  onClick={() => setShowCreatePassword(!showCreatePassword)}
                >
                  {showCreatePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </div>
              </div>
              <PasswordStrengthBar password={password} className="mt-2" />
            </div>

            {/* ROLE SELECTION */}
            <div className="relative" ref={roleDropdownRef}>
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-2 font-inter">
                <T>ROLE SELECTION</T></label>
              <button
                type="button"
                onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full px-6 text-[13px] sm:text-[14px] text-gray-800 flex items-center justify-between border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs cursor-pointer font-inter"
              >
                <span className="font-medium text-gray-800">{role}</span>
                <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${roleDropdownOpen ? "rotate-180" : ""}`} />
              </button>

              {roleDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 py-1.5 z-50 animate-in fade-in zoom-in-95 overflow-hidden">
                  {ROLE_OPTIONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => { setRole(r); setRoleDropdownOpen(false); }}
                      className={`w-full text-left px-5 py-3 text-[13px] transition-colors cursor-pointer flex items-center justify-between font-inter ${
                        role === r ? "bg-[#005C66]/5 text-[#005C66] font-semibold" : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span>{r}</span>
                      {role === r && <Check className="w-4 h-4 text-[#005C66]" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </form>

          {createError && <p className="text-xs text-red-600 font-medium">{createError}</p>}
        </div>
      )}

      {/* Users Table */}
      <DataTable
        data={users}
        columns={tableColumns}
        loading={loading}
        pagination={{
          currentPage: page,
          totalPages,
          totalItems: total,
          itemsPerPage: limit,
          onPageChange: setPage,
          onRowsChange: (rows) => { setLimit(rows); setPage(1); },
        }}
        emptyState={
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <p className="text-[14px] font-semibold text-gray-500"><T>No team members yet</T></p>
            <p className="text-[12px] text-gray-400"><T>Use the form above to invite your first team member.</T></p>
          </div>
        }
      />

      {/* Change Password Modal */}
      {changePasswordUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 animate-in fade-in duration-200"
          onClick={() => { setChangePasswordUser(null); setActionError(""); }}
        >
          <div
            className="bg-white rounded-[36px] p-7 sm:p-9 lg:p-10 max-w-[540px] w-full relative shadow-2xl space-y-6 animate-in zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => { setChangePasswordUser(null); setActionError(""); }}
              className="absolute right-6 top-6 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <h3 className="text-[20px] sm:text-[22px] font-bold font-poppins text-gray-900 mb-1">
                <T>Change Password</T></h3>
              <p className="text-[12px] sm:text-[13px] text-gray-500 font-inter">
                <T>Update security credentials for</T> {changePasswordUser.full_name}
              </p>
            </div>

            <form onSubmit={handleUpdatePassword} noValidate className="space-y-4">
              <div>
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-2 font-inter">
                  <T>NEW PASSWORD</T></label>
                <div className="relative">
                  <div className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showNewPassword ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={tr("Enter new password")}
                    className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full pl-12 pr-12 text-[13px] sm:text-[14px] text-gray-800 placeholder:text-gray-400 border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs font-inter"
                  />
                  <div
                    className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer transition-colors"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </div>
                </div>
              </div>

              <PasswordStrengthBar password={newPassword} />

              <div>
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block mb-2 font-inter">
                  <T>CONFIRM PASSWORD</T></label>
                <div className="relative">
                  <div className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={tr("Confirm new password")}
                    className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full pl-12 pr-12 text-[13px] sm:text-[14px] text-gray-800 placeholder:text-gray-400 border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs font-inter"
                  />
                  <div
                    className="absolute right-5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer transition-colors"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </div>
                </div>
              </div>

              {actionError && <p className="text-xs text-red-600 font-medium">{actionError}</p>}

              <div className="flex items-center justify-center gap-3.5 pt-3">
                <button
                  type="button"
                  onClick={() => { setChangePasswordUser(null); setActionError(""); }}
                  className="h-[44px] px-8 rounded-full border border-gray-300 text-[#D9383A] hover:bg-red-50/50 text-[13px] font-medium cursor-pointer transition-colors flex items-center justify-center font-inter"
                >
                  <T>Cancel</T></button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="h-[44px] px-8 rounded-full bg-[#005C66] text-white hover:bg-[#004d55] text-[13px] font-medium cursor-pointer transition-colors shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 font-inter"
                >
                  <T>{actionLoading ? "Updating..." : "Update Password →"}</T>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Ownership Modal */}
      {transferOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 animate-in fade-in duration-200"
          onClick={() => { setTransferOpen(false); setActionError(""); }}
        >
          <div
            className="bg-white rounded-[36px] p-7 sm:p-9 max-w-[480px] w-full relative shadow-2xl space-y-6 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => { setTransferOpen(false); setActionError(""); }}
              className="absolute right-6 top-6 w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <h3 className="text-[20px] sm:text-[22px] font-bold font-poppins text-gray-900 mb-1.5">
                <T>Transfer Account Ownership</T></h3>
              <p className="text-[12px] sm:text-[13px] text-gray-500 font-inter leading-relaxed">
                <T>Transfer full administrative control to another team member. You will lose owner privileges after this action.</T></p>
            </div>

            <div className="space-y-2 relative" ref={transferDropdownRef}>
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider block font-inter">
                <T>SELECT NEW OWNER</T></label>

              <button
                type="button"
                onClick={() => setTransferDropdownOpen(!transferDropdownOpen)}
                className="w-full h-[48px] sm:h-[50px] bg-[#F4F5F7] rounded-full px-5 flex items-center justify-between text-[13px] sm:text-[14px] text-gray-800 border-none focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all shadow-xs cursor-pointer font-inter"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Search className="w-4 h-4 text-gray-400 shrink-0" />
                  <span className={`truncate ${selectedNewOwnerName ? "font-medium text-gray-900" : "text-gray-400"}`}>
                    <T>{selectedNewOwnerName || "Search team members..."}</T>
                  </span>
                </div>
                <ChevronDown className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${transferDropdownOpen ? "rotate-180" : ""}`} />
              </button>

              {transferDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50 animate-in fade-in zoom-in-95">
                  <div className="p-2 border-b border-gray-100 bg-gray-50/50">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        autoFocus
                        value={transferSearchQuery}
                        onChange={(e) => setTransferSearchQuery(e.target.value)}
                        placeholder={tr("Search by name or role...")}
                        className="w-full h-8 pl-8 pr-3 text-[12px] bg-white rounded-lg border border-gray-200 focus:outline-none focus:ring-1 focus:ring-[#005C66]/30 text-gray-800"
                        onClick={(e) => e.stopPropagation()}
                      />
                    </div>
                  </div>

                  <div className="max-h-56 overflow-y-auto divide-y divide-gray-50 [scrollbar-width:thin]">
                    {filteredCandidates.length === 0 ? (
                      <div className="p-4 text-center text-xs text-gray-400 font-inter">
                        <T>No other team members found</T></div>
                    ) : (
                      filteredCandidates.map((candidate) => {
                        const isSelected = selectedNewOwnerId === candidate.id;
                        return (
                          <div
                            key={candidate.id}
                            onClick={() => {
                              setSelectedNewOwnerId(candidate.id);
                              setSelectedNewOwnerName(`${candidate.full_name} (${candidate.role})`);
                              setTransferDropdownOpen(false);
                            }}
                            className={`px-4 py-3 flex items-center justify-between cursor-pointer transition-colors font-inter ${
                              isSelected ? "bg-[#EAF8FA]" : "hover:bg-gray-50"
                            }`}
                          >
                            <div>
                              <p className="text-[13px] font-semibold text-gray-900 leading-tight">{candidate.full_name}</p>
                              <p className="text-[11px] text-gray-500 mt-0.5">{tr(candidate.role)}</p>
                            </div>
                            {isSelected && <Check className="w-4 h-4 text-gray-900 shrink-0" />}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {actionError && <p className="text-xs text-red-600 font-medium">{actionError}</p>}

            <div className="flex items-center justify-center gap-3.5 pt-3">
              <button
                type="button"
                onClick={() => { setTransferOpen(false); setActionError(""); }}
                className="h-[44px] px-8 rounded-full border border-gray-300 text-[#D9383A] hover:bg-red-50/50 text-[13px] font-medium cursor-pointer transition-colors flex items-center justify-center font-inter"
              >
                <T>Cancel</T></button>
              <button
                type="button"
                disabled={!selectedNewOwnerId || actionLoading}
                onClick={handleTransferOwnership}
                className="h-[44px] px-8 rounded-full bg-[#005C66] text-white hover:bg-[#004d55] text-[13px] font-medium cursor-pointer transition-colors shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 font-inter"
              >
                <T>{actionLoading ? "Transferring..." : "Transfer Ownership →"}</T>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modals */}
      <SuccessModal
        isOpen={passwordSuccessModalOpen}
        onClose={() => setPasswordSuccessModalOpen(false)}
        title={tr("Password Updated")}
        message={tr("The user can now log in with the new password.")}
        actionText="Done"
        onAction={() => setPasswordSuccessModalOpen(false)}
      />

      <SuccessModal
        isOpen={transferSuccessModalOpen}
        onClose={() => setTransferSuccessModalOpen(false)}
        title={tr("Ownership Transferred")}
        message={tr("Full administrative control has been transferred to the selected team member.")}
        actionText="Done"
        onAction={() => setTransferSuccessModalOpen(false)}
      />

      <Modal
        isOpen={!!pendingStatusUser}
        onClose={() => { if (!statusUpdating) setPendingStatusUser(null); }}
        title={pendingStatusUser?.status === "active" ? tr("Deactivate user?") : tr("Activate user?")}
        maxWidth="max-w-[440px]"
      >
        <p className="text-sm text-gray-600 mb-6">
          {pendingStatusUser?.status === "active"
            ? `${pendingStatusUser.full_name} will no longer be able to sign in.`
            : `${pendingStatusUser?.full_name} will be able to sign in again.`}
        </p>
        <div className="flex justify-end gap-3">
          <button type="button" disabled={statusUpdating} onClick={() => setPendingStatusUser(null)} className="px-5 py-2.5 rounded-full border border-gray-200 text-sm text-gray-700 disabled:opacity-50">
            <T>Cancel</T></button>
          <button type="button" disabled={statusUpdating} onClick={handleToggleActive} className="px-5 py-2.5 rounded-full bg-primary text-white text-sm disabled:opacity-50">
            <T>{statusUpdating ? "Updating..." : pendingStatusUser?.status === "active" ? "Deactivate" : "Activate"}</T>
          </button>
        </div>
      </Modal>

      <Modal
        isOpen={!!pendingDeleteUser}
        onClose={() => { if (!deleting) setPendingDeleteUser(null); }}
        title={tr("Delete user?")}
        maxWidth="max-w-[440px]"
      >
        <p className="text-sm text-gray-600 mb-2 font-semibold">{pendingDeleteUser?.full_name} ({pendingDeleteUser?.email})</p>
        <p className="text-sm text-gray-600 mb-6">
          <T>This user will no longer be able to sign in and will be removed from the list. The email address can be used again for a new user.</T></p>
        <div className="flex justify-end gap-3">
          <button type="button" disabled={deleting} onClick={() => setPendingDeleteUser(null)} className="px-5 py-2.5 rounded-full border border-gray-200 text-sm text-gray-700 disabled:opacity-50">
            <T>Cancel</T></button>
          <button type="button" disabled={deleting} onClick={handleDeleteUser} className="px-5 py-2.5 rounded-full bg-red-600 text-white text-sm disabled:opacity-50">
            <T>{deleting ? "Deleting..." : "Delete"}</T>
          </button>
        </div>
      </Modal>

      {/* Toggle Error Modal */}
      <Modal
        isOpen={!!toggleError}
        onClose={() => setToggleError("")}
        maxWidth="max-w-[460px]"
        className="text-center p-8 lg:p-10"
      >
        <div className="flex flex-col items-center">
          <div className="mb-6 flex justify-center">
            <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center">
              <X className="w-8 h-8 text-red-600" />
            </div>
          </div>
          <h3 className="text-fs-20 lg:text-fs-22 font-bold text-gray-900 mb-3 font-poppins leading-tight">
            <T>Action Failed</T></h3>
          <p className="text-fs-13 lg:text-fs-14 text-gray-500 mb-8 max-w-sm leading-relaxed mx-auto font-normal">
            {toggleError}
          </p>
          <div className="flex justify-center w-full">
            <button
              type="button"
              onClick={() => setToggleError("")}
              className="py-2.5 px-8 text-fs-13 lg:text-fs-14 font-medium bg-red-600 text-white hover:bg-red-700 rounded-full shadow-sm transition-colors cursor-pointer"
            >
              <T>Close</T></button>
          </div>
        </div>
      </Modal>

      {/* Action Menu (fixed-positioned, outside table stacking context) */}
      {activeMenuId && (
        <div
          ref={menuRef}
          className="fixed mt-1.5 w-52 bg-white rounded-2xl shadow-2xl border border-gray-100 p-1.5 z-[100] animate-in fade-in zoom-in-95 text-left divide-y divide-gray-50"
          style={{ top: menuPos.top, right: menuPos.right }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              const row = users.find((u) => u.id === activeMenuId);
              if (row) {
                setChangePasswordUser(row);
                setNewPassword("");
                setConfirmPassword("");
                setActionError("");
              }
              setActiveMenuId(null);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-[13px] text-gray-800 hover:bg-gray-50 rounded-xl cursor-pointer transition-colors font-medium font-inter"
          >
            <RotateCcw className="w-4 h-4 text-gray-400 shrink-0" />
            <span><T>Change Password</T></span>
          </button>
          <button
            type="button"
            onClick={() => {
              const row = users.find((u) => u.id === activeMenuId);
              if (row) setPendingDeleteUser(row);
              setActiveMenuId(null);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-[13px] text-red-600 hover:bg-red-50 rounded-xl cursor-pointer transition-colors font-medium font-inter"
          >
            <Trash2 className="w-4 h-4 shrink-0" />
            <span><T>Delete User</T></span>
          </button>
        </div>
      )}
    </div>
  );
}

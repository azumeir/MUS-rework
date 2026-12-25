'use client';

import React, { useState, useEffect } from 'react';
import RoleGuard from '@/components/RoleGuard';
import { adminApi } from '@/lib/api';
import { User } from '@/lib/types';
import { formatDay } from '@/lib/dateUtils';
import Dialog from '@/components/Dialog';
import {
  divided,
  field,
  FormField,
  muted,
  Notice,
  NoticeMessage,
  page,
  PageHeader,
  primaryButton,
  secondaryButton,
  SelectField,
  tableHead,
} from '@/components/ui';

const ROLES = ['Student', 'Staff', 'Admin', 'Guest'];
const EMPTY_USER = { firstName: '', lastName: '', email: '', role: 'Staff', phone: '', password: '' };
const cell = 'py-3 pr-6 align-top';

export default function ManageRolesPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('All');
  const [notification, setNotification] = useState<NoticeMessage | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [newUser, setNewUser] = useState(EMPTY_USER);

  useEffect(() => {
    loadUsers();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const data = await adminApi.getUsers();
      if (data?.users) {
        setUsers(data.users);
      }
    } catch (error) {
      setNotification({
        type: 'error',
        text: `Accounts could not be loaded. ${error instanceof Error ? error.message : 'Please try again.'}`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (userId: number | string, newRole: string) => {
    const previousUser = users.find((u) => u.id === userId);
    const previousRole = previousUser?.role;
    try {
      setNotification(null);
      await adminApi.updateUserRole(userId, newRole);
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
      );
      setNotification({
        type: 'success',
        text: `${previousUser?.email} is now ${newRole === 'Admin' ? 'an administrator' : `a ${newRole.toLowerCase()}`}.`,
      });
    } catch (err: any) {
      if (previousRole) {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, role: previousRole } : u))
        );
      }
      setNotification({
        type: 'error',
        text: err.message || 'The role was not changed.',
      });
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.email || !newUser.password) {
      setNotification({ type: 'error', text: 'Email and password are required.' });
      return;
    }

    try {
      setCreateLoading(true);
      const res = await adminApi.createUser({
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        email: newUser.email,
        role: newUser.role,
        phone: newUser.phone,
        password: newUser.password,
      });

      if (res.user) {
        setUsers((prev) => [res.user, ...prev]);
      }
      setNotification({
        type: 'success',
        text: `${newUser.email} now has a ${newUser.role.toLowerCase()} account.`,
      });
      setShowCreateModal(false);
      setNewUser(EMPTY_USER);
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err.message || 'The account was not created.',
      });
    } finally {
      setCreateLoading(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchRole =
      selectedRoleFilter === 'All' ||
      u.role.toLowerCase() === selectedRoleFilter.toLowerCase();
    const matchSearch =
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.name && u.name.toLowerCase().includes(search.toLowerCase())) ||
      (u.studentId && u.studentId.toLowerCase().includes(search.toLowerCase()));
    return matchRole && matchSearch;
  });

  const update = (key: keyof typeof EMPTY_USER) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setNewUser((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <RoleGuard allowedRoles={['Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Accounts" intro="A new role applies straight away. That person sees the new menus after they sign in again.">
          <button type="button" onClick={() => setShowCreateModal(true)} className={primaryButton}>
            Add staff or admin
          </button>
        </PageHeader>

        <div className="mt-6 empty:hidden">
          <Notice notice={notification} onDismiss={() => setNotification(null)} />
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <input
            type="search"
            aria-label="Search accounts"
            placeholder="Search by name, email or student ID"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full sm:w-96 ${field}`}
          />
          <select aria-label="Show role" value={selectedRoleFilter} onChange={(e) => setSelectedRoleFilter(e.target.value)} className={field}>
            <option value="All">All roles</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        </div>

        {filteredUsers.length === 0 ? (
          <p className="py-6 text-base">{loading ? 'Loading accounts...' : 'No accounts match.'}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-base">
              <thead className={tableHead}>
                <tr>
                  <th className="py-3 pr-6">Name</th>
                  <th className="py-3 pr-6">Student ID</th>
                  <th className="py-3 pr-6">Phone</th>
                  <th className="py-3 pr-6">Joined</th>
                  <th className="py-3">Role</th>
                </tr>
              </thead>
              <tbody className={divided}>
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td className={cell}>
                      <p className="font-semibold">{user.name || user.firstName || 'No name'}</p>
                      <p className={`text-sm ${muted}`}>{user.email}</p>
                    </td>
                    <td className={cell}>{user.studentId || 'None'}</td>
                    <td className={cell}>{user.phone || 'None'}</td>
                    <td className={cell}>{user.joinDate ? formatDay(user.joinDate.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' }) : 'Unknown'}</td>
                    <td className="py-3 align-top">
                      <select
                        aria-label={`Role for ${user.email}`}
                        value={user.role}
                        onChange={(e) => handleRoleChange(user.id, e.target.value)}
                        className={field}
                      >
                        {(ROLES.includes(user.role) ? ROLES : [user.role, ...ROLES]).map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {showCreateModal && (
          <Dialog title="Add staff or admin" onClose={() => setShowCreateModal(false)}>
            <form onSubmit={handleCreateUser} className="space-y-5">
              <SelectField id="new-role" label="Role" value={newUser.role} onChange={update('role')}>
                <option value="Staff">Staff: events, polls, orders and posts</option>
                <option value="Admin">Admin: everything, including accounts</option>
              </SelectField>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
                <FormField id="new-first-name" label="First name" autoComplete="off" value={newUser.firstName} onChange={update('firstName')} />
                <FormField id="new-last-name" label="Last name" autoComplete="off" value={newUser.lastName} onChange={update('lastName')} />
              </div>
              <FormField id="new-email" label="Email address" type="email" required autoComplete="off" value={newUser.email} onChange={update('email')} />
              <FormField id="new-phone" label="Phone number, optional" type="tel" autoComplete="off" value={newUser.phone} onChange={update('phone')} />
              <FormField
                id="new-password"
                label="First password"
                type="password"
                required
                autoComplete="new-password"
                value={newUser.password}
                onChange={update('password')}
                hint="At least 8 characters, with upper and lower case letters, a number and a symbol"
              />
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCreateModal(false)} className={secondaryButton}>
                  Cancel
                </button>
                <button type="submit" disabled={createLoading} className={primaryButton}>
                  {createLoading ? 'Adding...' : 'Add account'}
                </button>
              </div>
            </form>
          </Dialog>
        )}
      </div>
    </RoleGuard>
  );
}

'use client';

import React, { useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import { CheckCircle2, Circle, Trash2, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/FormControls';
import { getFollowUpState } from '@/lib/clients/client-directory-helpers';
import type { GlobalLeadTodoDTO } from '@/lib/services/lead-followup-service';
import { cn, formatUtcDate } from '@/lib/utils';
import { LeadSearchPicker, SelectedLeadOption } from './LeadSearchPicker';

export function FollowUpTodosTab({
  todos,
  todayIst,
  baseClientsPath,
  currentUserId,
  employees,
  localLeadOptions,
  addingTodo,
  busyTodoId,
  onAddTodo,
  onToggleTodo,
  onDeleteTodo,
}: {
  todos: GlobalLeadTodoDTO[];
  todayIst: string;
  baseClientsPath: '/admin/clients' | '/workspace/clients';
  currentUserId: string;
  employees: Array<{ id: string; name: string }>;
  localLeadOptions: SelectedLeadOption[];
  addingTodo: boolean;
  busyTodoId: string | null;
  onAddTodo: (params: {
    clientId: string;
    clientLabel: string;
    clientType: 'CLIENT' | 'LEAD';
    title: string;
    dueDate: string;
    assignedToId: string;
    onDone: () => void;
  }) => Promise<void>;
  onToggleTodo: (todo: GlobalLeadTodoDTO) => Promise<void>;
  onDeleteTodo: (todo: GlobalLeadTodoDTO) => Promise<void>;
}) {
  const [selectedLead, setSelectedLead] = useState<SelectedLeadOption | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newAssignee, setNewAssignee] = useState(currentUserId);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onAddTodo({
            clientId: selectedLead?.id || '',
            clientLabel: selectedLead?.label || 'Lead',
            clientType: selectedLead?.clientType || 'LEAD',
            title: newTitle,
            dueDate: newDueDate,
            assignedToId: newAssignee,
            onDone: () => {
              setNewTitle('');
              setNewDueDate('');
            },
          });
        }}
        className="p-gutter-md lg:px-gutter-lg border-b border-outline-variant bg-surface-container-low/40 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
      >
        <div className="sm:col-span-3">
          <LeadSearchPicker
            value={selectedLead}
            onChange={setSelectedLead}
            localFallbackOptions={localLeadOptions}
          />
        </div>
        <div className="sm:col-span-4">
          <Input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Action item (e.g. Call after 5 PM)..."
            className="py-1.5 text-body-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            type="date"
            aria-label="Due date"
            value={newDueDate}
            onChange={(e) => setNewDueDate(e.target.value)}
            className="py-1.5 text-body-sm"
          />
        </div>
        <div className="sm:col-span-2">
          <Select
            aria-label="Assign to"
            value={newAssignee}
            onChange={(e) => setNewAssignee(e.target.value)}
            className="py-1.5 text-body-sm"
          >
            <option value="">Unassigned</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-1">
          <Button type="submit" size="sm" loading={addingTodo} className="w-full">
            Add
          </Button>
        </div>
      </form>

      {todos.length === 0 ? (
        <p className="p-gutter-xl text-center font-body text-body-md text-on-surface-variant">
          No lead to-dos match these filters.
        </p>
      ) : (
        <ul className="divide-y divide-outline-variant">
          {todos.map((td) => {
            const st = td.isDone ? 'none' : getFollowUpState(td.dueDate, todayIst);
            const busy = busyTodoId === td.id;
            const confirming = confirmDeleteId === td.id;

            return (
              <li
                key={td.id}
                className="px-gutter-lg py-2.5 flex items-center justify-between gap-3 hover:bg-surface-container-low/40 transition-colors"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onToggleTodo(td)}
                    aria-label={td.isDone ? `Mark ${td.code} open` : `Complete ${td.code}`}
                    className="mt-0.5 shrink-0"
                  >
                    {td.isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-success" />
                    ) : (
                      <Circle className="w-4 h-4 text-outline hover:text-primary" />
                    )}
                  </button>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.2 rounded bg-surface-container border border-outline-variant font-mono text-[11px] text-on-surface-variant">
                        {td.code}
                      </span>
                      <span
                        className={cn(
                          'font-body text-body-md',
                          td.isDone ? 'line-through text-outline' : 'text-on-surface'
                        )}
                      >
                        {td.title}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-body text-body-sm text-outline">
                      <Link
                        href={`${baseClientsPath}/${td.clientId}`}
                        className="font-label text-primary hover:underline"
                      >
                        {td.clientName}
                      </Link>
                      {td.dueDate && (
                        <span
                          className={cn(
                            'px-1.5 py-0.2 rounded font-label text-[11px] tabular-nums',
                            st === 'overdue'
                              ? 'bg-error-container text-on-error-container'
                              : st === 'today'
                                ? 'bg-warning-container text-on-warning-container'
                                : 'bg-surface-container text-on-surface-variant'
                          )}
                        >
                          {st === 'overdue'
                            ? `Overdue · ${formatUtcDate(td.dueDate)}`
                            : st === 'today'
                              ? 'Due Today'
                              : `Due ${formatUtcDate(td.dueDate)}`}
                        </span>
                      )}
                      {td.assignedToName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" aria-hidden="true" />
                          {td.assignedToName}
                        </span>
                      )}
                      {td.isDone && td.completedByName && (
                        <span>· Done by {td.completedByName}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {confirming ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          void onDeleteTodo(td).then(() => setConfirmDeleteId(null));
                        }}
                        className="px-2 py-0.5 rounded bg-error text-on-error font-label text-[11px]"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 rounded border border-outline-variant font-label text-[11px]"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmDeleteId(td.id)}
                      aria-label={`Delete ${td.code}`}
                      className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}


import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '@/models/constants';

export const createTaskSchema = z.object({
  description: z.string().trim().max(4000).optional().default(''),
  clientId: z.string().min(1, 'Please select a client.'),
  serviceCategoryId: z.string().min(1, 'Please select a service category.'),
  initialOwnerId: z.string().nullable().optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z
    .string()
    .min(1, 'Due date is required.')
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid due date.'),
  checklistSteps: z.array(z.string().trim().min(1).max(300)).max(50).optional().default([]),
});

export const createBatchTasksSchema = z.object({
  description: z.string().trim().max(4000).optional().default(''),
  clientId: z.string().min(1, 'Please select a client.'),
  initialOwnerId: z.string().nullable().optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  items: z
    .array(
      z.object({
        serviceCategoryId: z.string().min(1, 'Service category is required.'),
        dueDate: z
          .string()
          .min(1, 'Due date is required.')
          .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid due date.'),
        checklistSteps: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
      })
    )
    .min(1, 'Select at least one service.')
    .max(25, 'You can create up to 25 service tasks at once.'),
});

export const updateTaskSchema = z.object({
  description: z.string().trim().max(4000).optional(),
  clientId: z.string().optional(),
  serviceCategoryId: z.string().optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid due date.')
    .optional(),
  status: z.enum(TASK_STATUSES).optional(),
  checklistSteps: z
    .array(
      z.object({
        id: z.string().optional(),
        label: z.string().trim().min(1).max(300),
        isVerified: z.boolean().optional(),
      })
    )
    .max(50)
    .optional(),
});

export const releaseTaskSchema = z.object({
  handoverNote: z.string().trim().optional().default(''),
});

export const reassignTaskSchema = z.object({
  ownerId: z.string().nullable(),
  note: z.string().trim().optional().default(''),
});

export const progressUpdateSchema = z.object({
  progressPercent: z.number().int().min(0).max(100),
  note: z.string().trim().min(1, 'Progress note is required.'),
});

export const remarkSchema = z.object({
  note: z.string().trim().min(1, 'Remark text is required.'),
});

export const toggleChecklistSchema = z.object({
  itemId: z.string().min(1),
  isVerified: z.boolean(),
});

export const bulkTaskActionSchema = z.object({
  taskIds: z.array(z.string().min(1)).min(1).max(100),
  action: z.enum(['REASSIGN', 'UPDATE_STATUS', 'RELEASE_TO_POOL']),
  ownerId: z.string().optional(),
  status: z.enum(TASK_STATUSES).optional(),
  handoverNote: z.string().trim().max(500).optional(),
});

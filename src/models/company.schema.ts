import { z } from 'zod';

export const CompanySchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1).max(100),
  address: z.string().min(1).max(200),
  phone: z.string().min(8).max(20).regex(/^[0-9+\-\s]+$/),
  email: z.string().email().optional(),
  website: z.string().url().optional(),
  status: z.enum(['ACTIVE', 'DELETED']).default('ACTIVE'),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  deletedAt: z.string().optional()
});

export type Company = z.infer<typeof CompanySchema>;
export const UpdateCompanySchema = CompanySchema.partial();
export type CreateCompanyDto = Omit<z.infer<typeof CompanySchema>, 'id'|'createdAt'|'updatedAt'|'deletedAt'|'status'>;
export type UpdateCompanyDto = z.infer<typeof UpdateCompanySchema>;
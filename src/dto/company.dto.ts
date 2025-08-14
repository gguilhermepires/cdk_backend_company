import { Company } from '../models/company.schema';

export type CreateCompanyDto = Omit<Company, 'id'>;
export type UpdateCompanyDto = Partial<Company>;
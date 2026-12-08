import { z } from 'zod';

export const tableStyleSchema = z.strictObject({
  header: z.boolean(),
  firstColumn: z.boolean(),
  tone: z.enum(['blue', 'green', 'neutral']),
});
export type TableStyle = z.infer<typeof tableStyleSchema>;
export const defaultTableStyle: TableStyle = { header: true, firstColumn: true, tone: 'blue' };

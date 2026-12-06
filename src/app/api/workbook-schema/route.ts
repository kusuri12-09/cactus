import { z } from 'zod';
import {
  WORKBOOK_IMPORT_VERSION,
  workbookExample,
  workbookImportSchema,
} from '@/lib/workbook-import';

export function GET() {
  return Response.json({
    version: WORKBOOK_IMPORT_VERSION,
    schema: z.toJSONSchema(workbookImportSchema, { io: 'input' }),
    example: workbookExample,
  });
}

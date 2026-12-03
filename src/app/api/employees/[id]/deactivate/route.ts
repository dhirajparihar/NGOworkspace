import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth, handleApiError, ApiError } from '@/lib/auth/api-guard';
import { deactivateEmployeeSchema } from '@/lib/validation/employee';
import { deactivateEmployeeAccount } from '@/lib/services/employee-service';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user: actor } = await requireApiAuth({ role: 'ADMIN' });
    const { id } = await params;
    const body = await req.json();
    const parsed = deactivateEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid deactivation payload.');
    }

    const result = await deactivateEmployeeAccount(
      actor,
      id,
      parsed.data.resolution,
      parsed.data.targetEmployeeId
    );

    return NextResponse.json({
      ok: true,
      affectedTaskCount: result.affectedTaskCount,
      status: result.employee.status,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

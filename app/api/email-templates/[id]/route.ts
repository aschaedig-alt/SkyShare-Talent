import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/route-auth";
import { isAppTemplateId, TEMPLATE_PERMISSION } from "@/lib/email-templates/shared";
import { getTemplateState, resetTemplate, saveTemplate, undoTemplate } from "@/lib/email-templates/server";

// App email templates (lib/email-templates). The same people who can send an email
// can change its default.
//   GET                          { saved, canUndo }
//   PUT  { subject, bodyHtml }   save as the new default ({{tokens}} already in place)
//   POST { action: "undo" }      put the previous default back
//   DELETE                       use the app's original text again

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

async function guard(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!isAppTemplateId(id)) return { error: NextResponse.json({ message: "Unknown email template." }, { status: 404 }) };
  const auth = await requireApiPermission(TEMPLATE_PERMISSION[id]);
  if (!auth.ok) return { error: (auth as { ok: false; response: Response }).response };
  return { id, actor: auth.user.email ?? auth.user.name ?? null };
}
const fail = (e: unknown) => NextResponse.json({ message: e instanceof Error ? e.message : "That did not save." }, { status: 400 });

export async function GET(_r: Request, ctx: Ctx) {
  const g = await guard(ctx);
  if ("error" in g) return g.error;
  return NextResponse.json(await getTemplateState(g.id));
}

export async function PUT(request: Request, ctx: Ctx) {
  const g = await guard(ctx);
  if ("error" in g) return g.error;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    return NextResponse.json(await saveTemplate(g.id, { subject: body.subject, bodyHtml: body.bodyHtml }, g.actor));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(request: Request, ctx: Ctx) {
  const g = await guard(ctx);
  if ("error" in g) return g.error;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (body.action !== "undo") return fail(new Error("Unknown action."));
  try {
    return NextResponse.json(await undoTemplate(g.id));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_r: Request, ctx: Ctx) {
  const g = await guard(ctx);
  if ("error" in g) return g.error;
  return NextResponse.json(await resetTemplate(g.id));
}

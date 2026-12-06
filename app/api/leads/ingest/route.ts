import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey);

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      full_name,
      email,
      phone_number,
      company_name,
      instagram_username,
      source = 'email_campaign',
      stage = 'warm_lead',
      assigned_agent_email,
      org_id,
      eligible_agent_emails,
      initial_note,
      estimated_value = 0,
      is_qualified = false
    } = body;

    if (!full_name) {
      return NextResponse.json(
        { success: false, error: 'full_name is required' },
        { status: 400 }
      );
    }

    const rawIg = typeof instagram_username === 'string' ? instagram_username.trim() : '';
    const normalizedIgUsername = rawIg
      ? rawIg.startsWith('@')
        ? rawIg
        : `@${rawIg}`
      : null;

    const normalizedOrgId = typeof org_id === 'string' && org_id.trim() ? org_id.trim() : null;
    const normalizedEligible: string[] = Array.isArray(eligible_agent_emails)
      ? eligible_agent_emails
          .map((e: any) => String(e || '').trim().toLowerCase())
          .filter(Boolean)
      : [];

    // Resolve tenant/team email scope so duplicate detection never collides across organizations
    let scopeEmails: string[] | null = null;
    if (normalizedEligible.length > 0) {
      scopeEmails = normalizedEligible;
    } else if (normalizedOrgId) {
      const { data: orgStaff } = await supabase
        .from('staff_members')
        .select('email')
        .eq('org_id', normalizedOrgId)
        .eq('is_active', true);

      scopeEmails = (orgStaff || [])
        .map((s: any) => String(s.email || '').trim().toLowerCase())
        .filter(Boolean);
    }

    // =========================================================================
    // 0. DUPLICATE & REPEAT INQUIRY DETECTION RULE
    // If the lead exists in the database (within scope):
    // - Keep their previously assigned agent
    // - Move to 'repeat_lead' (Repeat Inquiries)
    // - Do not reassign unless transferred by agent inside
    // =========================================================================
    let existingLead: any = null;

    if (email && email.trim()) {
      let emailQuery = supabase
        .from('sales_leads')
        .select('*')
        .ilike('email', email.trim())
        .order('created_at', { ascending: false })
        .limit(1);

      if (scopeEmails && scopeEmails.length > 0) {
        emailQuery = emailQuery.in('assigned_agent_email', scopeEmails);
      }

      const { data: emailMatches } = await emailQuery;
      if (emailMatches && emailMatches.length > 0) {
        existingLead = emailMatches[0];
      }
    }

    if (!existingLead && normalizedIgUsername) {
      let igQuery = supabase
        .from('sales_leads')
        .select('*')
        .ilike('instagram_username', normalizedIgUsername)
        .order('created_at', { ascending: false })
        .limit(1);

      if (scopeEmails && scopeEmails.length > 0) {
        igQuery = igQuery.in('assigned_agent_email', scopeEmails);
      }

      const { data: igMatches } = await igQuery;
      if (igMatches && igMatches.length > 0) {
        existingLead = igMatches[0];
      }
    }

    if (!existingLead && phone_number && phone_number.trim()) {
      const cleanPhone = phone_number.replace(/[^0-9]/g, '');
      if (cleanPhone.length >= 7) {
        let phoneQuery = supabase
          .from('sales_leads')
          .select('*')
          .not('phone_number', 'is', null);

        if (scopeEmails && scopeEmails.length > 0) {
          phoneQuery = phoneQuery.in('assigned_agent_email', scopeEmails);
        }

        const { data: allPhoneLeads } = await phoneQuery;

        if (allPhoneLeads) {
          existingLead = allPhoneLeads.find((l: any) => {
            if (!l.phone_number) return false;
            const p = l.phone_number.replace(/[^0-9]/g, '');
            return p.endsWith(cleanPhone.slice(-8)) || cleanPhone.endsWith(p.slice(-8));
          });
        }
      }
    }

    if (!existingLead && full_name && full_name.trim()) {
      let nameQuery = supabase
        .from('sales_leads')
        .select('*')
        .ilike('full_name', full_name.trim())
        .order('created_at', { ascending: false })
        .limit(1);

      if (scopeEmails && scopeEmails.length > 0) {
        nameQuery = nameQuery.in('assigned_agent_email', scopeEmails);
      }

      const { data: nameMatches } = await nameQuery;
      if (nameMatches && nameMatches.length > 0) {
        existingLead = nameMatches[0];
      }
    }

    if (existingLead) {
      // PRESERVE ASSIGNED AGENT
      const assignedEmail = existingLead.assigned_agent_email || 'atulah@cillah.dev';
      const assignedId = existingLead.assigned_agent_id || null;

      let assignedAgentName: string | null = null;
      if (assignedEmail) {
        const { data: existingStaff } = await supabase
          .from('staff_members')
          .select('full_name')
          .ilike('email', assignedEmail)
          .maybeSingle();
        assignedAgentName = existingStaff?.full_name || null;
      }

      const updatePayload: any = {
        stage: 'repeat_lead', // LANDS IN REPEAT INQUIRIES
        assigned_agent_email: assignedEmail,
        assigned_agent_id: assignedId,
        last_interaction_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      if (phone_number && (!existingLead.phone_number || existingLead.phone_number === 'N/A')) {
        updatePayload.phone_number = phone_number;
      }
      if (company_name && !existingLead.company_name) {
        updatePayload.company_name = company_name;
      }
      if (email && !existingLead.email) {
        updatePayload.email = email;
      }
      if (normalizedIgUsername && !existingLead.instagram_username) {
        updatePayload.instagram_username = normalizedIgUsername;
      }
      if (initial_note) {
        updatePayload.initial_note = initial_note;
      }

      const { data: updatedLead, error: updateErr } = await supabase
        .from('sales_leads')
        .update(updatePayload)
        .eq('id', existingLead.id)
        .select('*')
        .single();

      if (updateErr) {
        console.error('Error updating repeat inquiry:', updateErr);
        return NextResponse.json({ success: false, error: updateErr.message }, { status: 500 });
      }

      // Record interaction note
      const repeatNoteText = `Repeat inquiry received via ${source}. Automatically routed to Repeat Inquiries under assigned agent ${assignedEmail}.${initial_note ? ` Note: ${initial_note}` : ''}`;

      await supabase.from('lead_notes').insert({
        lead_id: existingLead.id,
        author_email: assignedEmail,
        author_name: 'Repeat Inquiry Detector',
        source: source === 'email_campaign' ? 'email_reply' : source,
        note_text: repeatNoteText
      });

      return NextResponse.json({
        success: true,
        is_repeat: true,
        message: `Existing lead recognized. Moved to Repeat Inquiries under assigned agent (${assignedEmail}).`,
        lead: updatedLead,
        assigned_to: {
          email: assignedEmail,
          agent_id: assignedId,
          full_name: assignedAgentName
        }
      });
    }

    let finalAgentEmail = assigned_agent_email?.trim();
    let finalAgentId: string | null = null;
    let finalAgentName: string | null = null;

    // 1. Target specific agent if requested
    if (finalAgentEmail && finalAgentEmail !== 'auto') {
      const { data: staff, error: staffError } = await supabase
        .from('staff_members')
        .select('id, email, full_name, crm_id')
        .eq('email', finalAgentEmail)
        .single();

      if (staffError || !staff) {
        return NextResponse.json(
          {
            success: false,
            error: `Staff member with email '${finalAgentEmail}' not found in CRM.`
          },
          { status: 404 }
        );
      }
      finalAgentId = staff.id;
      finalAgentName = staff.full_name;
    } else {
      // 2. Scoped Round-Robin Assignment among active Sales agents
      let rrQuery = supabase
        .from('staff_members')
        .select('id, email, full_name, crm_id, last_assigned_at')
        .eq('is_active', true);

      if (normalizedOrgId) {
        rrQuery = rrQuery.eq('org_id', normalizedOrgId);
      }

      if (normalizedEligible.length > 0) {
        rrQuery = rrQuery.in('email', normalizedEligible);
      } else {
        rrQuery = rrQuery.eq('role', 'sales');
      }

      const { data: activeAgents, error: rrError } = await rrQuery
        .order('last_assigned_at', { ascending: true, nullsFirst: true })
        .order('email', { ascending: true })
        .limit(1);

      if (rrError || !activeAgents || activeAgents.length === 0) {
        // Fallback to Sales Admin if no active agent found
        const { data: defaultAdmin } = await supabase
          .from('staff_members')
          .select('id, email, full_name, crm_id')
          .eq('email', 'atulah@cillah.dev')
          .single();

        if (defaultAdmin) {
          finalAgentEmail = defaultAdmin.email;
          finalAgentId = defaultAdmin.id;
          finalAgentName = defaultAdmin.full_name;
        }
      } else {
        const selectedAgent = activeAgents[0];
        finalAgentEmail = selectedAgent.email;
        finalAgentId = selectedAgent.id;
        finalAgentName = selectedAgent.full_name;

        // Update last_assigned_at for round robin sequence
        await supabase
          .from('staff_members')
          .update({ last_assigned_at: new Date().toISOString() })
          .eq('id', selectedAgent.id);
      }
    }

    // 3. Insert Lead into Database
    const { data: lead, error: leadError } = await supabase
      .from('sales_leads')
      .insert({
        full_name,
        email: email || null,
        phone_number: phone_number || null,
        company_name: company_name || null,
        instagram_username: normalizedIgUsername,
        source,
        stage,
        assigned_agent_email: finalAgentEmail,
        assigned_agent_id: finalAgentId,
        estimated_value,
        is_qualified,
        initial_note: initial_note || null
      })
      .select('*')
      .single();

    if (leadError) {
      console.error('Error inserting lead:', leadError);
      return NextResponse.json(
        { success: false, error: leadError.message },
        { status: 500 }
      );
    }

    // 4. Create Initial Interaction Note if provided
    if (initial_note) {
      await supabase.from('lead_notes').insert({
        lead_id: lead.id,
        author_email: finalAgentEmail || 'system@cillah.dev',
        author_name: source === 'instagram_dm' ? 'Rosy Instagram DM Agent' : 'Campaign Webhook Bot',
        source: source === 'email_campaign' ? 'email_reply' : source,
        note_text: initial_note
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Lead ingested successfully',
      lead,
      assigned_to: {
        email: finalAgentEmail,
        agent_id: finalAgentId,
        full_name: finalAgentName
      }
    });
  } catch (err: any) {
    console.error('Ingest endpoint error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal Server Error' },
      { status: 500 }
    );
  }
}

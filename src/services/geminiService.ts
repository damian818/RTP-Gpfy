import { GoogleGenAI } from "@google/genai";

// Standard lazy initialization to avoid crashing if key is missing
let aiInstance: any = null;

function getAI() {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set in the environment.");
    }
    aiInstance = new GoogleGenAI({ apiKey });
  }
  return aiInstance;
}

export async function generateProjectSummary(projectName: string, status: 'Victory' | 'Churn', durationWeeks?: number, logs: any[] = []) {
  const ai = getAI();
  
  const riskHistory = logs.filter(l => l.type === 'RiskLevel').map(l => `- Risk changed to ${l.newValue} (${l.reason || 'No reason'})`).join('\n');
  const situationHistory = logs.filter(l => l.type === 'CurrentSituation').map(l => `- Update: ${l.newValue}`).join('\n');

  const systemInstruction = `You are an AI assistant for a project resource tracker. 
  Your goal is to generate a "${status}" summary for a project. 
  - Keep it very concise (3-5 short bullet points).
  - Do NOT include a subject line or title.
  - ${status === 'Victory' ? 'Highlight key milestones and team resilience.' : 'Empathize with the churn while acknowledging effort.'}
  - Focus on the journey and evolution of the project.`;

  const prompt = `
  Project Name: ${projectName}
  Status: ${status}
  ${durationWeeks ? `Duration: ${durationWeeks} weeks` : ''}

  Project History Context:
  ${riskHistory ? `Risk Evolution:\n${riskHistory}` : 'No significant risk changes recorded.'}
  
  Updates:
  ${situationHistory ? `Recent Situations:\n${situationHistory}` : 'No situation updates recorded.'}
  
  Write a ${status === 'Victory' ? 'victory memo' : 'churn summary'} that summarizes the project's journey.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        systemInstruction
      }
    });

    return response.text || (status === 'Victory' ? "Great job team!" : "We gave it our best.");
  } catch (error) {
    console.error("Gemini Magic Error:", error);
    return status === 'Victory' ? "Congratulations to the team on a successful project!" : "The project has concluded. Hard work was recognized.";
  }
}

export async function suggestBackupAssignees(
  projectsToCover: any[],
  allProjects: any[],
  teamMembers: any[],
  outOfOfficeId: string
) {
  const ai = getAI();
  
  // Calculate current loads for all team members (excluding the OOO member and inactive ones)
  const availableMembers = teamMembers.filter(t => t.id !== outOfOfficeId && t.isActive !== false);
  const pmLoads = availableMembers.filter(t => t.roles.includes('PM')).map(m => {
    const activeCount = allProjects.filter(p => p.pmId === m.id && p.stage !== 'Done' && p.stage !== 'Churned' && p.stage !== 'On Hold').length;
    return { id: m.id, name: m.name, role: 'PM', activeProjects: activeCount };
  });
  
  const faLoads = availableMembers.filter(t => t.roles.includes('FA')).map(m => {
    const activeCount = allProjects.filter(p => p.faId === m.id && p.stage !== 'Done' && p.stage !== 'Churned' && p.stage !== 'On Hold').length;
    return { id: m.id, name: m.name, role: 'FA', activeProjects: activeCount };
  });

  const projectsContext = projectsToCover.map(p => ({
    id: p.id,
    name: p.name,
    clientSize: p.clientSize || 'Unknown',
    needsPm: p.pmId === outOfOfficeId || !p.pmId,
    needsFa: p.faId === outOfOfficeId || !p.faId
  }));

  const systemInstruction = `You are an AI assistant for a project resource tracker.
  Your goal is to suggest backup assignees for projects being covered because a team member is out of office.
  Consider project size and current team member load (distribute fairly among team members with fewer active projects).
  Return a valid JSON array of objects with exactly this signature:
  [
    {
      "projectId": "string",
      "suggestedPmId": "string" (or null if not needed/no fit),
      "suggestedFaId": "string" (or null if not needed),
      "reason": "string" (brief explanation for the choice)
    }
  ]
  Output ONLY raw JSON with no markdown formatting or \`\`\`json blocks. Return an empty array if no suggestions can be made.`;

  const prompt = `
  Projects needing coverage:
  ${JSON.stringify(projectsContext, null, 2)}
  
  Available PMs and their current project load:
  ${JSON.stringify(pmLoads, null, 2)}
  
  Available FAs and their current project load:
  ${JSON.stringify(faLoads, null, 2)}
  
  Provide the suggested backups for each project prioritizing those with the least load.
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });

    const text = response.text || "[]";
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.error("Gemini Suggestion Error:", error);
    return [];
  }
}


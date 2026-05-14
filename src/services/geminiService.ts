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

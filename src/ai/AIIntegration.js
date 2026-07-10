const OpenAI = require('openai');

class AIIntegration {
  constructor(config) {
    const apiKey = typeof config === 'string' ? config : config.apiKey;
    this.apiKey = apiKey;
    this.model = (config.model || 'gpt-4');
    this.maxTokens = (config.maxTokens || 4000);
    this.temperature = (config.temperature || 0.3);

    this.client = new OpenAI({ apiKey: this.apiKey });
  }

  async editWithAI(code, userRequest, context = {}) {
    const prompt = PromptBuilder.build({ code, userRequest, context });

    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: [
        { role: 'system', content: this.getSystemPrompt() },
        { role: 'user', content: prompt }
      ],
      temperature: this.temperature,
      max_tokens: this.maxTokens
    });

    const aiContent = response.choices[0].message.content;
    return ResponseParser.parse(aiContent);
  }

  getSystemPrompt() {
    return [
      'You are an expert JavaScript developer specializing in React and code transformation.',
      '',
      'Rules:',
      '1. Always maintain the same variable names and imports',
      '2. Keep the code minified if it was minified',
      '3. Preserve all functionality except what is being changed',
      '4. Generate valid syntax',
      '5. Return the complete transformed code',
      '',
      'Return your response as JSON with:',
      '{ "success": true/false, "code": "the transformed code", "changes": [...], "confidence": 0-1 }'
    ].join('\n');
  }
}

class PromptBuilder {
  static build({ code, userRequest, context }) {
    return [
      'Current code (minified):',
      '```javascript',
      code,
      '```',
      '',
      'Context:',
      JSON.stringify(context, null, 2),
      '',
      'User Request:',
      userRequest,
      '',
      'Please transform the code to fulfill this request.'
    ].join('\n');
  }
}

class ResponseParser {
  static parse(response) {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      const codeMatch = response.match(/```javascript\n([\s\S]*?)\n```/);
      if (codeMatch) {
        return { success: true, code: codeMatch[1], changes: ['Extracted from code block'], confidence: 0.8 };
      }
      return { success: true, code: response, changes: ['Full response as code'], confidence: 0.5 };
    } catch (error) {
      return { success: false, error: error.message, code: null };
    }
  }
}

module.exports = AIIntegration;
module.exports.PromptBuilder = PromptBuilder;
module.exports.ResponseParser = ResponseParser;

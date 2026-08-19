# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Gemini::HttpClient do
  subject(:client) { described_class.new(model: 'gemini-3.5-flash', timeout: 10) }

  describe '#parse_response (private — tested via send)' do
    def build_response(status:, body:)
      instance_double(Faraday::Response, success?: status == 200, status: status, body: body)
    end

    def gemini_body(text)
      { candidates: [{ content: { parts: [{ text: text }] } }] }.to_json
    end

    context 'clean JSON response' do
      it 'parses JSON directly' do
        response = build_response(status: 200, body: gemini_body('{"result": "success"}'))
        result = client.send(:parse_response, response)

        expect(result).to eq({ 'result' => 'success' })
      end
    end

    context 'markdown-wrapped JSON (the bug)' do
      it 'strips ```json fences before parsing' do
        wrapped = "```json\n{\"skills\": [{\"level\": 3}]}\n```"
        response = build_response(status: 200, body: gemini_body(wrapped))
        result = client.send(:parse_response, response)

        expect(result).to eq({ 'skills' => [{ 'level' => 3 }] })
      end

      it 'strips ``` fences without language tag' do
        wrapped = "```\n{\"data\": true}\n```"
        response = build_response(status: 200, body: gemini_body(wrapped))
        result = client.send(:parse_response, response)

        expect(result).to eq({ 'data' => true })
      end

      it 'handles fences with extra whitespace' do
        wrapped = "  ```json  \n  {\"key\": \"value\"}  \n  ```  "
        response = build_response(status: 200, body: gemini_body(wrapped))
        result = client.send(:parse_response, response)

        expect(result).to eq({ 'key' => 'value' })
      end
    end

    context 'non-JSON text response' do
      it 'returns raw text when content is not valid JSON' do
        response = build_response(status: 200, body: gemini_body('Just a plain text answer'))
        result = client.send(:parse_response, response)

        expect(result).to eq('Just a plain text answer')
      end
    end

    context 'error responses' do
      it 'raises RateLimitError on 429' do
        response = build_response(status: 429, body: 'rate limited')

        expect { client.send(:parse_response, response) }
          .to raise_error(Gemini::HttpClient::RateLimitError)
      end

      it 'raises ApiError on 500' do
        response = build_response(status: 500, body: 'internal error')

        expect { client.send(:parse_response, response) }
          .to raise_error(Gemini::HttpClient::ApiError)
      end

      it 'raises ApiError when response has no content' do
        empty_body = { candidates: [{ content: { parts: [{ text: nil }] } }] }.to_json
        response = build_response(status: 200, body: empty_body)

        expect { client.send(:parse_response, response) }
          .to raise_error(Gemini::HttpClient::ApiError, /No content/)
      end
    end
  end
end

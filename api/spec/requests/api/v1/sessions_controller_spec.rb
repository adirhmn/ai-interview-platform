# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Api::V1::SessionsController, type: :request do
  let!(:organization) { Organization.create!(name: 'Test Corp', scheme: 'test-corp', identifier: 'test-corp', host: 'test-corp.example.com') }
  let!(:user) { User.create!(email: 'assessor@test.com', password: 'password123', role: 'admin') }
  let(:auth_token) { JsonWebToken.encode(user_id: user.id, role: user.role, scheme: organization.scheme) }
  let(:headers) { { 'Authorization' => "Bearer #{auth_token}", 'Content-Type' => 'application/json' } }

  let!(:assessment) do
    Assessment.create!(
      tenant_id: organization.id,
      created_by: user.id,
      name: 'Software Engineer Assessment',
      time_limit_min: 30,
      language: 'en'
    )
  end

  let!(:session_record) do
    Session.create!(
      tenant_id: organization.id,
      assessment: assessment,
      candidate_name: 'John Doe',
      status: 'pending'
    )
  end

  before do
    # Set up tenant context for each test
    RequestStore.store[:organization] = organization
    RequestStore.store[:tenant_id] = organization.id
  end

  after { RequestStore.clear! }

  # ── CREATE ────────────────────────────────────────────────────────────────────

  describe 'POST /api/v1/assessments/:assessment_id/sessions' do
    let(:valid_params) { { session: { candidate_name: 'Jane Smith' } } }

    it 'creates a new session and returns invite_url' do
      post "/api/v1/assessments/#{assessment.id}/sessions", params: valid_params.to_json, headers: headers

      expect(response).to have_http_status(:created)
      body = JSON.parse(response.body)
      expect(body['session']['candidate_name']).to eq('Jane Smith')
      expect(body['session']['status']).to eq('pending')
      expect(body['invite_url']).to include('/interview/')
    end

    it 'allows creating a session without candidate_name' do
      post "/api/v1/assessments/#{assessment.id}/sessions",
           params: { session: { candidate_name: '' } }.to_json,
           headers: headers

      expect(response).to have_http_status(:created)
      body = JSON.parse(response.body)
      expect(body['session']['candidate_name']).to be_nil
    end

    context 'duplicate candidate name prevention' do
      it 'rejects duplicate candidate names (case-insensitive)' do
        post "/api/v1/assessments/#{assessment.id}/sessions",
             params: { session: { candidate_name: 'john doe' } }.to_json,
             headers: headers

        expect(response).to have_http_status(:unprocessable_entity)
        body = JSON.parse(response.body)
        expect(body['errors'].first['message']).to include("already exists")
      end

      it 'rejects duplicate with mixed casing' do
        post "/api/v1/assessments/#{assessment.id}/sessions",
             params: { session: { candidate_name: 'JOHN DOE' } }.to_json,
             headers: headers

        expect(response).to have_http_status(:unprocessable_entity)
      end

      it 'allows different names' do
        post "/api/v1/assessments/#{assessment.id}/sessions",
             params: { session: { candidate_name: 'Different Person' } }.to_json,
             headers: headers

        expect(response).to have_http_status(:created)
      end
    end

    it 'returns 404 for non-existent assessment' do
      post "/api/v1/assessments/99999/sessions", params: valid_params.to_json, headers: headers

      expect(response).to have_http_status(:not_found)
    end
  end

  # ── DESTROY ───────────────────────────────────────────────────────────────────

  describe 'DELETE /api/v1/sessions/:id' do
    it 'deletes the session successfully' do
      delete "/api/v1/sessions/#{session_record.id}", headers: headers

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body['message']).to eq('Session deleted successfully')
      expect(Session.unscoped.find_by(id: session_record.id)).to be_nil
    end

    it 'cascades deletion to associated transcript_turns' do
      session_record.transcript_turns.create!(
        turn_number: 1, speaker: 'candidate', text: 'Hello'
      )

      expect {
        delete "/api/v1/sessions/#{session_record.id}", headers: headers
      }.to change(TranscriptTurn, :count).by(-1)
    end

    it 'returns 404 for non-existent session' do
      delete "/api/v1/sessions/99999", headers: headers

      expect(response).to have_http_status(:not_found)
    end
  end

  # ── REINVITE ──────────────────────────────────────────────────────────────────

  describe 'POST /api/v1/sessions/:id/reinvite' do
    before do
      session_record.update!(status: 'ended', end_reason: 'error', ended_at: Time.current)
      session_record.transcript_turns.create!(
        turn_number: 1, speaker: 'ai', text: 'Hello, tell me about your experience.'
      )
    end

    it 'resets session to pending and generates new invite token' do
      old_token = session_record.invite_token

      post "/api/v1/sessions/#{session_record.id}/reinvite", headers: headers

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body['session']['status']).to eq('pending')
      expect(body['session']['end_reason']).to be_nil
      expect(body['session']['invite_token']).not_to eq(old_token)
      expect(body['invite_url']).to include('/interview/')
    end

    it 'clears existing transcript turns' do
      expect {
        post "/api/v1/sessions/#{session_record.id}/reinvite", headers: headers
      }.to change(TranscriptTurn, :count).by(-1)
    end
  end

  # ── INDEX ─────────────────────────────────────────────────────────────────────

  describe 'GET /api/v1/assessments/:assessment_id/sessions' do
    it 'returns all sessions for the assessment' do
      get "/api/v1/assessments/#{assessment.id}/sessions", headers: headers

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body['sessions']).to be_an(Array)
      expect(body['sessions'].length).to eq(1)
      expect(body['sessions'].first['candidate_name']).to eq('John Doe')
    end

    it 'includes end_reason in response' do
      session_record.update!(status: 'ended', end_reason: 'error')

      get "/api/v1/assessments/#{assessment.id}/sessions", headers: headers

      body = JSON.parse(response.body)
      expect(body['sessions'].first['end_reason']).to eq('error')
    end
  end

  # ── CANDIDATE INFO (no JWT — invite token only) ─────────────────────────────

  describe 'GET /api/v1/sessions/:token/candidate' do
    it 'returns candidate info via invite token' do
      get "/api/v1/sessions/#{session_record.invite_token}/candidate"

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body['session_id']).to eq(session_record.id)
      expect(body['role_title']).to eq('Software Engineer Assessment')
      expect(body['time_limit_min']).to eq(30)
    end

    it 'returns 404 for invalid token' do
      get "/api/v1/sessions/invalid-token-here/candidate"

      expect(response).to have_http_status(:not_found)
    end

    it 'returns session status and end_reason' do
      session_record.update!(status: 'ended', end_reason: 'all_covered')

      get "/api/v1/sessions/#{session_record.invite_token}/candidate"

      body = JSON.parse(response.body)
      expect(body['session_status']).to eq('ended')
      expect(body['end_reason']).to eq('all_covered')
    end
  end

  # ── TENANT ISOLATION ────────────────────────────────────────────────────────

  describe 'tenant isolation' do
    let!(:other_org) { Organization.create!(name: 'Other Corp', scheme: 'other-corp', identifier: 'other-corp', host: 'other-corp.example.com') }
    let!(:other_assessment) do
      Assessment.unscoped.create!(
        tenant_id: other_org.id,
        created_by: user.id,
        name: 'Other Assessment',
        time_limit_min: 30
      )
    end
    let!(:other_session) do
      Session.unscoped.create!(
        tenant_id: other_org.id,
        assessment: other_assessment,
        candidate_name: 'Other Candidate',
        status: 'pending'
      )
    end

    it 'cannot access sessions from another tenant' do
      delete "/api/v1/sessions/#{other_session.id}", headers: headers

      expect(response).to have_http_status(:not_found)
    end

    it 'index only returns current tenant sessions' do
      get "/api/v1/assessments/#{assessment.id}/sessions", headers: headers

      body = JSON.parse(response.body)
      session_ids = body['sessions'].map { |s| s['id'] }
      expect(session_ids).not_to include(other_session.id)
    end
  end
end

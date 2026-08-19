# frozen_string_literal: true

require 'rails_helper'

RSpec.describe FitGapGeneratorWorker, type: :worker do
  let!(:org_a) { Organization.create!(name: 'Org A', scheme: 'org-a', identifier: 'org-a', host: 'org-a.example.com') }
  let!(:org_b) { Organization.create!(name: 'Org B', scheme: 'org-b', identifier: 'org-b', host: 'org-b.example.com') }

  let!(:assessment_a) do
    Assessment.unscoped.create!(
      tenant_id: org_a.id, created_by: 1, name: 'Assessment A', time_limit_min: 30
    )
  end

  let!(:session_a) do
    Session.unscoped.create!(
      tenant_id: org_a.id, assessment: assessment_a, status: 'ended'
    )
  end

  let!(:portfolio_a) do
    Portfolio.create!(session: session_a, generation_status: 'complete')
  end

  let!(:vacancy_a) do
    Vacancy.unscoped.create!(
      tenant_id: org_a.id, created_by: 1, role_title: 'Engineer'
    )
  end

  let!(:vacancy_b) do
    Vacancy.unscoped.create!(
      tenant_id: org_b.id, created_by: 1, role_title: 'Designer'
    )
  end

  describe '#perform' do
    context 'same tenant (valid)' do
      it 'calls FitGap::Engine for same-tenant portfolio and vacancy' do
        engine = instance_double(FitGap::Engine)
        allow(FitGap::Engine).to receive(:new)
          .with(portfolio: portfolio_a, vacancy: vacancy_a)
          .and_return(engine)
        allow(engine).to receive(:call)

        described_class.new.perform(portfolio_a.id, vacancy_a.id)

        expect(engine).to have_received(:call)
      end
    end

    context 'cross-tenant (security violation)' do
      it 'blocks cross-tenant access and does NOT call Engine' do
        expect(FitGap::Engine).not_to receive(:new)

        described_class.new.perform(portfolio_a.id, vacancy_b.id)
      end

      it 'logs a security warning' do
        allow(Rails.logger).to receive(:error)

        described_class.new.perform(portfolio_a.id, vacancy_b.id)

        expect(Rails.logger).to have_received(:error).with(/Cross-tenant access attempt blocked/)
      end
    end

    context 'missing records' do
      it 'handles non-existent portfolio gracefully' do
        expect {
          described_class.new.perform(99999, vacancy_a.id)
        }.not_to raise_error
      end

      it 'handles non-existent vacancy gracefully' do
        expect {
          described_class.new.perform(portfolio_a.id, 99999)
        }.not_to raise_error
      end
    end
  end
end

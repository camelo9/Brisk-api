# BRisk API 🇧🇷

> Brazilian company intelligence and ownership analysis for AI agents
> Pay-per-query via x402 protocol — no signup, no API key, no subscription

## What is BRisk?

BRisk provides instant due diligence and ownership chain analysis
on Brazilian companies for AI agents worldwide.

Built on the x402 protocol — agents pay automatically in USDC
and receive structured intelligence in seconds.

## Live API
https://function-bun-production-936b.up.railway.app



## Products

| Endpoint | Price | Description |
|----------|-------|-------------|
| `GET /v1/quick/:cnpj` | $0.10 USDC | Status, partners, risk score, narrative summary |
| `GET /v1/company/:cnpj` | $0.50 USDC | Full due diligence — address, activity, deep risk analysis |
| `GET /v1/ownership/:cnpj` | $1.50 USDC | Recursive ownership chain — shells, laranjas, offshore, UBO identification |

## Real Example — Banco Master (Under Liquidation)

```json
GET /v1/ownership/33923798000100

{
  "cnpj": "33923798000100",
  "companyName": "BANCO MASTER S/A - EM LIQUIDACAO EXTRAJUDICIAL",
  "overallRiskScore": "HIGH",
  "overallRiskScore_numeric": 60,
  "summary": "HIGH RISK: BANCO MASTER S/A presents serious risk indicators. Critical issues: Company name indicates insolvency: LIQUIDACAO. Engagement strongly discouraged without thorough legal review.",
  "ultimateBeneficialOwners": [
    { "name": "DANIEL BUENO VORCARO", "role": "Presidente", "depth": 1 },
    { "name": "ANGELO ANTONIO RIBEIRO DA SILVA", "role": "Diretor", "depth": 1 },
    { "name": "FELIPE WALLACE SIMONSEN", "role": "Diretor", "depth": 1 },
    { "name": "LUIZ ANTONIO BULL", "role": "Diretor", "depth": 1 },
    { "name": "ANDRE KRUSCHEWSKY LIMA", "role": "Diretor", "depth": 1 },
    { "name": "AUGUSTO FERREIRA LIMA", "role": "Diretor", "depth": 1 }
  ],
  "uboIdentified": true,
  "laranjaPatterns": [],
  "allRiskFlags": [
    {
      "code": "FINANCIAL_DISTRESS",
      "severity": "CRITICAL",
      "detail": "Company name indicates insolvency: LIQUIDACAO"
    }
  ]
}


How x402 Payment Works

1. Agent sends: GET /v1/ownership/33923798000100
2. BRisk responds: 402 Payment Required
   {
     "protocol": "x402",
     "price": "1.50",
     "currency": "USDC",
     "network": "base",
     "recipient": "0x..."
   }
3. Agent pays $1.50 USDC on Base network automatically
4. Agent retries with X-PAYMENT header
5. BRisk delivers full ownership intelligence

Ownership Chain Analysis
BRisk recursively maps the ownership structure up to 2 levels deep:
COMPANY A (queried)
├── Partner: JOHN DOE (INDIVIDUAL) → UBO candidate
└── Partner: HOLDING X LTDA (CORPORATE)
    ├── Partner: JANE SMITH (INDIVIDUAL) → UBO candidate
    └── Partner: OFFSHORE INC (UNVERIFIED) → OFFSHORE_SUSPECTED flag

Automatically identifies:
	∙	Ultimate Beneficial Owners (UBO)
	∙	Shell holding structures
	∙	Offshore entities
	∙	Circular ownership
	∙	Unusually complex structures
Data Sources
	∙	Receita Federal do Brasil (Brazilian IRS)
	∙	More sources coming: CEIS/CNEP, Portal Transparencia, TSE, DataJud
Protocol
	∙	Network: Base (Ethereum L2)
	∙	Token: USDC
	∙	Protocol: x402 (x402.org)
	∙	Facilitator: Coinbase
Use Cases
	∙	Supplier due diligence for international companies
	∙	FCPA compliance screening
	∙	AML/KYC partner verification
	∙	M&A target analysis
	∙	Political risk assessment
Roadmap
	∙	Quick Check — $0.10
	∙	Due Diligence — $0.50
	∙	Ownership Chain with UBO — $1.50
	∙	Sanctions Check — CEIS/CNEP — $0.50
	∙	Government Contracts — Portal Transparencia — $0.50
	∙	Political Exposure — TSE cross-reference — $2.00
	∙	Court Records — DataJud — $1.00
	∙	Batch Analysis — $0.30/company
	∙	Real-time Monitor — $10/month
Built by
@camelo9 — fintech professional

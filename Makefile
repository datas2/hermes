.PHONY: help install dev chrome edge browser prod prod-chrome prod-edge test check typecheck build docker-build setup-service-accounts deploy-cloudrun deploy-cloudrun-demo clean-ar clean

DEV_URL := http://localhost:5173
PROD_URL := http://localhost:3001

CLOUDRUN_SERVICE ?= hermes
CLOUDRUN_DEMO_SERVICE ?= hermes-demo
CLOUDRUN_REGION ?= us-central1
AR_REPO ?= hermes
GCP_PROJECT ?= $(shell gcloud config get-value project 2>/dev/null)
AR_IMAGE = $(CLOUDRUN_REGION)-docker.pkg.dev/$(GCP_PROJECT)/$(AR_REPO)/$(CLOUDRUN_SERVICE):latest
AR_DEMO_IMAGE = $(CLOUDRUN_REGION)-docker.pkg.dev/$(GCP_PROJECT)/$(AR_REPO)/$(CLOUDRUN_DEMO_SERVICE):latest
PROD_SA_NAME ?= hermes-prod-sa
DEMO_SA_NAME ?= hermes-demo-sa
PROD_SA = $(PROD_SA_NAME)@$(GCP_PROJECT).iam.gserviceaccount.com
DEMO_SA = $(DEMO_SA_NAME)@$(GCP_PROJECT).iam.gserviceaccount.com

help: ## Show available commands
	@echo "MCS Metro — Development Commands"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36mmake %-14s\033[0m %s\n", $$1, $$2}'

install: ## Install npm dependencies
	npm install

dev: ## Start Node.js server and Vite frontend in dev mode
	npm run dev

chrome: ## Start dev mode and open in Google Chrome
	@( \
		for i in $$(seq 1 30); do \
			if curl -s $(DEV_URL) >/dev/null 2>&1; then \
				open -a "Google Chrome" $(DEV_URL); \
				exit 0; \
			fi; \
			sleep 0.5; \
		done; \
		open -a "Google Chrome" $(DEV_URL); \
	) & \
	npm run dev

edge: ## Start dev mode and open in Microsoft Edge
	@( \
		for i in $$(seq 1 30); do \
			if curl -s $(DEV_URL) >/dev/null 2>&1; then \
				open -a "Microsoft Edge" $(DEV_URL); \
				exit 0; \
			fi; \
			sleep 0.5; \
		done; \
		open -a "Microsoft Edge" $(DEV_URL); \
	) & \
	npm run dev

browser: ## Start dev mode and open in default browser
	@( \
		for i in $$(seq 1 30); do \
			if curl -s $(DEV_URL) >/dev/null 2>&1; then \
				open $(DEV_URL); \
				exit 0; \
			fi; \
			sleep 0.5; \
		done; \
		open $(DEV_URL); \
	) & \
	npm run dev

typecheck: ## Run TypeScript typecheck (frontend and backend)
	npm run typecheck

build: ## Build production bundles (dist and dist-server)
	npm run build

test: ## Run unit and integration test suites
	npm test

check: typecheck test build ## Run typecheck, tests, and full production build

prod: build ## Build and start Node.js server in production mode (port 3001)
	npm start

prod-chrome: build ## Start production server and open in Google Chrome
	@(sleep 1.5 && open -a "Google Chrome" $(PROD_URL)) & \
	npm start

prod-edge: build ## Start production server and open in Microsoft Edge
	@(sleep 1.5 && open -a "Microsoft Edge" $(PROD_URL)) & \
	npm start

docker-build: ## Build production Docker image locally
	docker build -t $(CLOUDRUN_SERVICE) .

setup-service-accounts: ## Create dedicated least-privilege Service Accounts for Prod and Demo Cloud Run services
	@test -n "$(GCP_PROJECT)" || (echo "Error: set GCP_PROJECT or run 'gcloud config set project <ID>'" && exit 1)
	gcloud iam service-accounts create $(PROD_SA_NAME) \
		--project=$(GCP_PROJECT) \
		--display-name="Hermes Production Cloud Run SA" 2>/dev/null || true
	gcloud iam service-accounts create $(DEMO_SA_NAME) \
		--project=$(GCP_PROJECT) \
		--display-name="Hermes Public Demo Cloud Run SA" 2>/dev/null || true
	gcloud projects add-iam-policy-binding $(GCP_PROJECT) \
		--member="serviceAccount:$(PROD_SA)" \
		--role="roles/cloudsql.client" >/dev/null
	gcloud projects add-iam-policy-binding $(GCP_PROJECT) \
		--member="serviceAccount:$(PROD_SA)" \
		--role="roles/secretmanager.secretAccessor" >/dev/null
	gcloud projects add-iam-policy-binding $(GCP_PROJECT) \
		--member="serviceAccount:$(DEMO_SA)" \
		--role="roles/logging.logWriter" >/dev/null

deploy-cloudrun: ## Build to Artifact Registry and deploy to Cloud Run (us-central1, min=0, max=3, 512Mi)
	@test -n "$(GCP_PROJECT)" || (echo "Error: set GCP_PROJECT or run 'gcloud config set project <ID>'" && exit 1)
	gcloud artifacts repositories create $(AR_REPO) --repository-format=docker --location=$(CLOUDRUN_REGION) 2>/dev/null || true
	gcloud builds submit --tag $(AR_IMAGE) .
	gcloud run deploy $(CLOUDRUN_SERVICE) \
		--image $(AR_IMAGE) \
		--region $(CLOUDRUN_REGION) \
		--service-account $(PROD_SA) \
		--allow-unauthenticated \
		--min-instances 0 \
		--max-instances 3 \
		--timeout 30s \
		--memory 512Mi \
		--cpu 1 \
		--concurrency 80 \
		--port 8080
	
deploy-cloudrun-demo: ## Build to Artifact Registry and deploy Public Demo to Cloud Run (us-central1, min=0, max=3, 512Mi)
	@test -n "$(GCP_PROJECT)" || (echo "Error: set GCP_PROJECT or run 'gcloud config set project <ID>'" && exit 1)
	gcloud artifacts repositories create $(AR_REPO) --repository-format=docker --location=$(CLOUDRUN_REGION) 2>/dev/null || true
	gcloud builds submit --tag $(AR_DEMO_IMAGE) .
	@SESSION_SECRET="$${DEMO_SESSION_SECRET:-$$(openssl rand -hex 32)}"; \
	gcloud run deploy $(CLOUDRUN_DEMO_SERVICE) \
		--image $(AR_DEMO_IMAGE) \
		--region $(CLOUDRUN_REGION) \
		--service-account $(DEMO_SA) \
		--allow-unauthenticated \
		--min-instances 0 \
		--max-instances 3 \
		--timeout 30s \
		--memory 512Mi \
		--cpu 1 \
		--concurrency 80 \
		--port 8080 \
		--set-env-vars "NODE_ENV=production,ALLOW_DEMO_LOGIN=true,SESSION_SECRET=$$SESSION_SECRET"

clean-ar: ## Keep only the 3 most recent Docker images in Artifact Registry
	@test -n "$(GCP_PROJECT)" || (echo "Error: set GCP_PROJECT or run 'gcloud config set project <ID>'" && exit 1)
	@printf '%s\n' '[{"name":"keep-last-3","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":3}}]' > /tmp/hermes-ar-policy.json
	gcloud artifacts repositories set-cleanup-policies $(AR_REPO) \
		--project=$(GCP_PROJECT) \
		--location=$(CLOUDRUN_REGION) \
		--policy=/tmp/hermes-ar-policy.json
	@rm -f /tmp/hermes-ar-policy.json

clean: ## Remove build artifacts
	rm -rf dist dist-server

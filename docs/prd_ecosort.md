# Product Requirements Document: EcoSort

**Document Owner:** Senior Product Manager  
**Project:** EcoSort  
**Date:** August 2026  
**Status:** Approved for Implementation

---

## 1. The Evolution of EcoSort (Storytelling Timeline)

The EcoSort product vision has iteratively matured to address behavioral, retention, and scaling challenges. This timeline outlines the pivot points that led to our current comprehensive solution:

*   **Phase 1: The Core Idea**
    *   *The Problem:* Waste gets mixed at the source, rendering traditional recycling highly inefficient or impossible.
    *   *The Solution:* An AI-powered sorting trash bin that automatically identifies and segregates waste at the moment of disposal, eliminating the reliance on human accuracy.
*   **Phase 2: The Incentive Problem**
    *   *The Problem:* We realized that students and everyday users often lack the intrinsic motivation to engage with smart bins or walk out of their way to use them.
    *   *The Pivot:* We introduced a gamified Mobile App where users scan a QR code upon disposal to earn reward points.
*   **Phase 3: The Retention Pivot**
    *   *The Problem:* Market data shows that generic "points/rewards" apps suffer from steep drop-off rates; users inevitably get bored, resulting in app deletion.
    *   *The Pivot:* We shifted our software value proposition from transactional rewards to a "Community." We envisioned a "Strava for Sustainability," featuring social feeds, leaderboards, RSVPs for offline planting/cleanup events, and verifiable CV certificates for ecological contributions, providing lasting intrinsic and social value.
*   **Phase 4: The Scaling & Revenue Problem**
    *   *The Problem:* How do we monetize hardware deployments at scale while handling massive, distributed volumes of waste?
    *   *The Pivot:* We integrated B2B partnerships with established recycling giants (e.g., BariQ, GoClean). EcoSort acts as a highly distributed, zero-cost upstream sorting supply chain. We monetize by providing these partners with pre-sorted, pure-stream recyclables at a premium.
*   **Phase 5: The Local Value Add**
    *   *The Problem:* Shipping plastic across long distances undermines the environmental mission and ignores the potential of the immediate community.
    *   *The Pivot:* We established a hyper-local circular economy model. Clean PET plastics sorted by EcoSort bins on university campuses are processed directly into 3D printing filament. This filament is then sold or provided to engineering and design students for prototyping, creating an immediate, tangible closed loop and generating a secondary, high-margin revenue stream.

---

## 2. Hardware Specifications

The EcoSort bin must be robust, reliable, and capable of autonomous operation with minimal maintenance.

*   **Sorting Mechanism:** A motorized rotating disk/carousel system that receives the waste item, pauses for classification, and then rotates to drop the item into the designated sub-bin (e.g., PET, Cans, General Waste, Paper).
*   **Sensor Suite:**
    *   *Vision Camera:* High-definition RGB/Depth camera positioned in the intake chute with integrated LED lighting for consistent illumination.
    *   *Fill-Level Sensors:* Ultrasonic or IR sensors in each sub-bin to detect when capacity reaches 85% and 100%.
    *   *Weight Sensors:* Load cells integrated into the base of each sub-bin to measure exact yield and detect anomalies (e.g., unusually heavy, dense items).
*   **User Interface:** A 10-inch embedded touch screen interface mounted at an ergonomic height for immediate user interaction, QR scanning, and active learning feedback (detailed below).
*   **Safety & Compliance:** Anti-pinch mechanisms on all moving parts and spill-resistant internal casing.

---

## 3. AI & Active Learning Specifications

The core proprietary value of EcoSort lies in its continually improving classification engine.

*   **Vision Model:** Edge-deployed Convolutional Neural Network (CNN) optimized for real-time inference (< 0.5 seconds per item) to prevent user bottlenecks.
*   **Active Learning Loop (The "Human-in-the-Loop" Engine):**
    *   When the model confidence score falls below a predetermined threshold (e.g., 85%), the touchscreen displays the camera feed of the item with the prompt: *"I think this is [Material]. Am I right?"*
    *   The user can confirm or correct the classification via the touchscreen.
    *   This verified interaction triggers a localized database entry, subsequently pushed to the cloud during off-peak hours to retrain and deploy updated model weights, ensuring the system adapts to new, hyper-local packaging trends.

---

## 4. Software Specifications

### 4.1 Mobile Application (User-Facing)
*   **Core Flow:** QR code generation for user authentication at the bin.
*   **Community Feed ("Strava for Sustainability"):** A social timeline showcasing friends' recycling streaks, milestones, and localized environmental impact metrics.
*   **Event Hub:** A module to discover, RSVP, and check-in to offline environmental initiatives (e.g., tree planting, beach cleanups).
*   **Credentials System:** Automated generation of verifiable certificates detailing a user's environmental impact (CO2 saved, events attended) suitable for LinkedIn or academic CVs.

### 4.2 Management Dashboard (Operator/B2B Facing)
*   **Fleet Management:** Map-based interface showing the real-time status, health, and fill levels of all deployed EcoSort bins.
*   **Logistics Optimization:** Automated generation of optimal collection routes based on predictive fill-rate analytics.
*   **Yield Analytics:** Real-time dashboards displaying the volume and weight of sorted materials, directly integrated with our B2B off-takers' ERP systems.

---

## 5. Business Model & Monetization

EcoSort leverages a multi-tiered revenue strategy:

1.  **Direct Sale of High-Value Scrap (Aluminum Cans):** Aluminum is one of the most infinitely recyclable and profitable materials. The bins sort pure aluminum cans which are sold directly to metal foundries and recycling facilities at high market rates.
2.  **Data & Upstream Supply to Recycling Giants:** Selling highly accurate, pre-sorted raw material (like plastics and paper, at a premium) to industrial recyclers (e.g., BariQ, GoClean) who benefit from drastically reduced secondary sorting costs.
3.  **Hyper-Local Circular Economy (PET to Filament):** Operating local micro-facilities to extrude sorted PET into 3D printing filament. This product is sold directly back to the university engineering departments and local maker spaces, generating high-margin revenue and cutting logistics costs.
4.  **Hardware-as-a-Service (HaaS):** Leasing the bins to corporate campuses, universities, and smart cities under a monthly subscription that covers maintenance, software updates, and impact reporting for their ESG (Environmental, Social, and Governance) compliance.

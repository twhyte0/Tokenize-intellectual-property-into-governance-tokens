;; Intellectual Property Tokenization & Governance Contract
;; Tokenizes IP into governance tokens with voting rights

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-found (err u101))
(define-constant err-unauthorized (err u102))
(define-constant err-insufficient-balance (err u103))
(define-constant err-already-exists (err u104))
(define-constant err-invalid-amount (err u105))
(define-constant err-proposal-closed (err u106))
(define-constant err-already-voted (err u107))
(define-constant err-proposal-active (err u108))
(define-constant err-insufficient-votes (err u109))

;; Data Variables
(define-data-var ip-count uint u0)
(define-data-var proposal-count uint u0)
(define-data-var total-revenue uint u0)

;; IP Asset Registry
(define-map ip-assets
  uint
  {
    creator: principal,
    name: (string-ascii 100),
    description: (string-ascii 500),
    total-tokens: uint,
    circulating-tokens: uint,
    revenue-pool: uint,
    is-active: bool,
    created-at: uint
  }
)

;; Token ownership per IP asset
(define-map ip-token-balances
  {ip-id: uint, holder: principal}
  uint
)

;; Governance proposals
(define-map proposals
  uint
  {
    ip-id: uint,
    proposer: principal,
    title: (string-ascii 100),
    description: (string-ascii 500),
    proposal-type: (string-ascii 50),
    votes-for: uint,
    votes-against: uint,
    is-active: bool,
    is-executed: bool,
    created-at: uint,
    ends-at: uint
  }
)

;; Vote tracking
(define-map votes
  {proposal-id: uint, voter: principal}
  {vote: bool, weight: uint}
)

;; Royalty tracking per IP
(define-map ip-royalties
  {ip-id: uint, recipient: principal}
  uint
)

;; Read-only functions

(define-read-only (get-ip-asset (ip-id uint))
  (map-get? ip-assets ip-id)
)

(define-read-only (get-token-balance (ip-id uint) (holder principal))
  (default-to u0 (map-get? ip-token-balances {ip-id: ip-id, holder: holder}))
)

(define-read-only (get-proposal (proposal-id uint))
  (map-get? proposals proposal-id)
)

(define-read-only (get-vote (proposal-id uint) (voter principal))
  (map-get? votes {proposal-id: proposal-id, voter: voter})
)

(define-read-only (get-voting-power (ip-id uint) (holder principal))
  (get-token-balance ip-id holder)
)

(define-read-only (get-ip-count)
  (var-get ip-count)
)

(define-read-only (get-proposal-count)
  (var-get proposal-count)
)

(define-read-only (calculate-ownership-percentage (ip-id uint) (holder principal))
  (let
    (
      (ip-info (unwrap! (get-ip-asset ip-id) u0))
      (holder-balance (get-token-balance ip-id holder))
      (total (get total-tokens ip-info))
    )
    (if (is-eq total u0)
      u0
      (/ (* holder-balance u10000) total) ;; Returns percentage * 100 (e.g., 2500 = 25%)
    )
  )
)

(define-read-only (get-unclaimed-royalties (ip-id uint) (recipient principal))
  (default-to u0 (map-get? ip-royalties {ip-id: ip-id, recipient: recipient}))
)

;; Public functions - IP Creation & Management

(define-public (create-ip-asset 
  (name (string-ascii 100)) 
  (description (string-ascii 500))
  (total-tokens uint))
  (let
    (
      (new-ip-id (+ (var-get ip-count) u1))
      (current-time burn-block-height)
    )
    (asserts! (> total-tokens u0) err-invalid-amount)
    
    ;; Create IP asset
    (map-set ip-assets new-ip-id {
      creator: tx-sender,
      name: name,
      description: description,
      total-tokens: total-tokens,
      circulating-tokens: u0,
      revenue-pool: u0,
      is-active: true,
      created-at: current-time
    })
    
    ;; Mint all tokens to creator initially
    (map-set ip-token-balances 
      {ip-id: new-ip-id, holder: tx-sender}
      total-tokens
    )
    
    (var-set ip-count new-ip-id)
    (ok new-ip-id)
  )
)

(define-public (transfer-ip-tokens (ip-id uint) (amount uint) (recipient principal))
  (let
    (
      (sender-balance (get-token-balance ip-id tx-sender))
      (recipient-balance (get-token-balance ip-id recipient))
    )
    (asserts! (>= sender-balance amount) err-insufficient-balance)
    (asserts! (is-some (get-ip-asset ip-id)) err-not-found)
    
    ;; Update balances
    (map-set ip-token-balances 
      {ip-id: ip-id, holder: tx-sender}
      (- sender-balance amount)
    )
    (map-set ip-token-balances 
      {ip-id: ip-id, holder: recipient}
      (+ recipient-balance amount)
    )
    
    (ok true)
  )
)

(define-public (distribute-tokens (ip-id uint) (recipients (list 50 {recipient: principal, amount: uint})))
  (let
    (
      (ip-info (unwrap! (get-ip-asset ip-id) err-not-found))
    )
    (asserts! (is-eq tx-sender (get creator ip-info)) err-unauthorized)
    
    (ok (map distribute-to-recipient recipients))
  )
)

(define-private (distribute-to-recipient (entry {recipient: principal, amount: uint}))
  (begin
    (unwrap-panic (transfer-ip-tokens u1 (get amount entry) (get recipient entry)))
    true
  )
)

;; Revenue & Royalty Management

(define-public (deposit-revenue (ip-id uint) (amount uint))
  (let
    (
      (ip-info (unwrap! (get-ip-asset ip-id) err-not-found))
    )
    ;; Transfer STX to contract
    (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))
    
    ;; Update revenue pool
    (map-set ip-assets ip-id 
      (merge ip-info {revenue-pool: (+ (get revenue-pool ip-info) amount)})
    )
    
    (var-set total-revenue (+ (var-get total-revenue) amount))
    (ok true)
  )
)

(define-public (distribute-royalties (ip-id uint))
  (let
    (
      (ip-info (unwrap! (get-ip-asset ip-id) err-not-found))
      (revenue (get revenue-pool ip-info))
    )
    (asserts! (> revenue u0) err-invalid-amount)
    
    ;; Reset revenue pool
    (map-set ip-assets ip-id 
      (merge ip-info {revenue-pool: u0})
    )
    
    (ok true)
  )
)

(define-public (claim-royalties (ip-id uint))
  (let
    (
      (ip-info (unwrap! (get-ip-asset ip-id) err-not-found))
      (holder-balance (get-token-balance ip-id tx-sender))
      (total-tokens (get total-tokens ip-info))
      (revenue-pool (get revenue-pool ip-info))
      (holder-share (/ (* holder-balance revenue-pool) total-tokens))
    )
    (asserts! (> holder-balance u0) err-insufficient-balance)
    (asserts! (> revenue-pool u0) err-invalid-amount)
    
    ;; Transfer proportional share
    (try! (as-contract (stx-transfer? holder-share tx-sender tx-sender)))
    
    ;; Update revenue pool
    (map-set ip-assets ip-id 
      (merge ip-info {revenue-pool: (- revenue-pool holder-share)})
    )
    
    (ok holder-share)
  )
)

;; Governance Functions

(define-public (create-proposal 
  (ip-id uint)
  (title (string-ascii 100))
  (description (string-ascii 500))
  (proposal-type (string-ascii 50))
  (duration uint))
  (let
    (
      (new-proposal-id (+ (var-get proposal-count) u1))
      (current-time burn-block-height)
      (holder-balance (get-token-balance ip-id tx-sender))
    )
    (asserts! (is-some (get-ip-asset ip-id)) err-not-found)
    (asserts! (> holder-balance u0) err-insufficient-balance)
    
    (map-set proposals new-proposal-id {
      ip-id: ip-id,
      proposer: tx-sender,
      title: title,
      description: description,
      proposal-type: proposal-type,
      votes-for: u0,
      votes-against: u0,
      is-active: true,
      is-executed: false,
      created-at: current-time,
      ends-at: (+ current-time duration)
    })
    
    (var-set proposal-count new-proposal-id)
    (ok new-proposal-id)
  )
)

(define-public (vote-on-proposal (proposal-id uint) (vote-for bool))
  (let
    (
      (proposal (unwrap! (get-proposal proposal-id) err-not-found))
      (ip-id (get ip-id proposal))
      (voting-power (get-voting-power ip-id tx-sender))
      (already-voted (is-some (get-vote proposal-id tx-sender)))
    )
    (asserts! (get is-active proposal) err-proposal-closed)
    (asserts! (not already-voted) err-already-voted)
    (asserts! (> voting-power u0) err-insufficient-votes)
    
    ;; Record vote
    (map-set votes 
      {proposal-id: proposal-id, voter: tx-sender}
      {vote: vote-for, weight: voting-power}
    )
    
    ;; Update vote counts
    (map-set proposals proposal-id
      (merge proposal {
        votes-for: (if vote-for 
          (+ (get votes-for proposal) voting-power)
          (get votes-for proposal)
        ),
        votes-against: (if vote-for
          (get votes-against proposal)
          (+ (get votes-against proposal) voting-power)
        )
      })
    )
    
    (ok true)
  )
)

(define-public (close-proposal (proposal-id uint))
  (let
    (
      (proposal (unwrap! (get-proposal proposal-id) err-not-found))
      (current-time burn-block-height)
    )
    (asserts! (get is-active proposal) err-proposal-closed)
    (asserts! (or 
      (is-eq tx-sender (get proposer proposal))
      (is-eq tx-sender contract-owner)
      (>= current-time (get ends-at proposal))
    ) err-unauthorized)
    
    (map-set proposals proposal-id
      (merge proposal {is-active: false})
    )
    
    (ok true)
  )
)

(define-public (execute-proposal (proposal-id uint))
  (let
    (
      (proposal (unwrap! (get-proposal proposal-id) err-not-found))
      (ip-info (unwrap! (get-ip-asset (get ip-id proposal)) err-not-found))
    )
    (asserts! (not (get is-active proposal)) err-proposal-active)
    (asserts! (not (get is-executed proposal)) err-already-exists)
    (asserts! (> (get votes-for proposal) (get votes-against proposal)) err-insufficient-votes)
    
    ;; Mark as executed
    (map-set proposals proposal-id
      (merge proposal {is-executed: true})
    )
    
    (ok true)
  )
)

;; Admin functions

(define-public (deactivate-ip-asset (ip-id uint))
  (let
    (
      (ip-info (unwrap! (get-ip-asset ip-id) err-not-found))
    )
    (asserts! (is-eq tx-sender contract-owner) err-owner-only)
    
    (map-set ip-assets ip-id
      (merge ip-info {is-active: false})
    )
    
    (ok true)
  )
)
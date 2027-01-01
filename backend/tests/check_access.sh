API=https://admin-delivery-date.preview.emergentagent.com/api
tok() { curl -s -X POST $API/auth/login -H "Content-Type: application/json" -d "{\"username\":\"$1\",\"password\":\"$2\"}" | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))"; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }
A=$(tok Soman Soman@123); L=$(tok TEST_limited Test@1234); R=$(tok TEST_reports Test@1234)
P=$(curl -s "$API/products" -H "Authorization: Bearer $A" | python3 -c "import sys,json;p=json.load(sys.stdin)[0];print(p['id'],p.get('closing_stock',0))"); PID=${P% *}; CS=${P#* }
J="-H Content-Type:application/json"
echo "limited settings PUT (403): $(code -X PUT "$API/admin/settings/delivery-charge?delivery_charge=1&option=DC2" -H "Authorization: Bearer $L")"
echo "limited product rename (403): $(code -X PUT $API/products/$PID -H "Authorization: Bearer $L" $J -d '{"name":"hack"}')"
echo "limited stock update (200): $(code -X PUT $API/products/$PID -H "Authorization: Bearer $L" $J -d "{\"closing_stock\":$CS}")"
echo "limited users GET (200): $(code $API/admin/users -H "Authorization: Bearer $L")"
echo "limited toggle user (403): $(code -X PUT $API/admin/users/xyz/toggle-active -H "Authorization: Bearer $L")"
echo "limited wallet (403): $(code -X POST $API/admin/users/xyz/add-wallet-balance -H "Authorization: Bearer $L" $J -d '{"amount":1}')"
echo "limited record-payment route allowed (not 403): $(code -X POST $API/admin/record-payment -H "Authorization: Bearer $L" $J -d '{}')"
echo "limited order update route allowed (not 403): $(code -X PUT $API/orders/nonexistent -H "Authorization: Bearer $L" $J -d '{}')"
echo "reports stock update (403): $(code -X PUT $API/products/$PID -H "Authorization: Bearer $R" $J -d "{\"closing_stock\":$CS}")"
echo "reports report GET (200): $(code "$API/admin/reports/daily-items" -H "Authorization: Bearer $R")"
echo "reports order update (403): $(code -X PUT $API/orders/nonexistent -H "Authorization: Bearer $R" $J -d '{}')"
echo "full settings GET (200): $(code $API/admin/settings/delivery-charge -H "Authorization: Bearer $A")"
# deactivation
C=$(tok TEST_cust_deact Test@1234)
echo "cust me before (200): $(code $API/auth/me -H "Authorization: Bearer $C")"
CID=$(curl -s $API/admin/users -H "Authorization: Bearer $A" | python3 -c "import sys,json;print([u['id'] for u in json.load(sys.stdin) if u['username']=='TEST_cust_deact'][0])")
curl -s -o /dev/null -X PUT $API/admin/users/$CID/toggle-active -H "Authorization: Bearer $A"
echo "cust me after deactivate (401): $(code $API/auth/me -H "Authorization: Bearer $C")"
curl -s $API/auth/me -H "Authorization: Bearer $C"; echo
# registration
echo "register: $(code -X POST $API/auth/register $J -d '{"username":"TEST_newreg","password":"Test@1234","phone":"9000000001"}')"
echo "login pending: $(curl -s -X POST $API/auth/login $J -d '{"username":"TEST_newreg","password":"Test@1234"}')"
RID=$(curl -s $API/admin/pending-users -H "Authorization: Bearer $A" | python3 -c "import sys,json;print([u['id'] for u in json.load(sys.stdin) if u['username']=='TEST_newreg'][0])")
echo "in users list before approval (False): $(curl -s $API/admin/users -H "Authorization: Bearer $A" | python3 -c "import sys,json;print(any(u['username']=='TEST_newreg' for u in json.load(sys.stdin)))")"
echo "approve: $(code -X PUT $API/admin/users/$RID/approve -H "Authorization: Bearer $A")"
echo "in users list after (True): $(curl -s $API/admin/users -H "Authorization: Bearer $A" | python3 -c "import sys,json;print(any(u['username']=='TEST_newreg' for u in json.load(sys.stdin)))")"
echo "login after approve (200): $(code -X POST $API/auth/login $J -d '{"username":"TEST_newreg","password":"Test@1234"}')"
echo "register2: $(code -X POST $API/auth/register $J -d '{"username":"TEST_newreg2","password":"Test@1234","phone":"9000000002"}')"
RID2=$(curl -s $API/admin/pending-users -H "Authorization: Bearer $A" | python3 -c "import sys,json;print([u['id'] for u in json.load(sys.stdin) if u['username']=='TEST_newreg2'][0])")
echo "reject: $(code -X PUT $API/admin/users/$RID2/reject -H "Authorization: Bearer $A")"
echo "login rejected (401): $(code -X POST $API/auth/login $J -d '{"username":"TEST_newreg2","password":"Test@1234"}')"
# cleanup
for u in TEST_limited TEST_reports TEST_cust_deact TEST_newreg; do
  ID=$(curl -s $API/admin/users -H "Authorization: Bearer $A" | python3 -c "import sys,json;l=[x['id'] for x in json.load(sys.stdin) if x['username']=='$u'];print(l[0] if l else '')")
  [ -n "$ID" ] && echo "delete $u: $(code -X DELETE $API/admin/users/$ID -H "Authorization: Bearer $A")"
done

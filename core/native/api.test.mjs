import test from "node:test"
import assert from "node:assert/strict"
import {request} from "./api.mjs"
test("Rejects missing HTTPS and embedded credentials",async()=>{
 for(const origin of ["http://localhost","https://name@example.org","https://example.org/api"])await assert.rejects(request(origin,"notes"),/HTTPS/)
})

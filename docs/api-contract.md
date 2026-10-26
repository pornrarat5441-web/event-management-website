POST /api/auth/login

Request
{
  "email": "amy@example.com",
  "password": "123456"
}

Response 200
{
  "userId": 15,
  "role": "VENDOR",
  "accessToken": "..."
}

Response 401
{
  "message": "Invalid email or password"
}

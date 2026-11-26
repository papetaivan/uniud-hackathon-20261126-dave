export type UserDto = {
	id: number;
	username: string;
	name: string;
	organization: string;
	rights: number;
	createdAt: string;
};

/** Who is signed in and with which rights; an anonymous visitor gets public rights only */
export type SessionDto = { user: UserDto | null; rights: number };

export type LoginDto = { username: string; password: string };

export type NewUserDto = { username: string; name: string; organization: string; rights: number; password: string };

/** A missing password keeps the current one */
export type UserUpdateDto = { name: string; organization: string; rights: number; password?: string };